"""Wispr Flow REST contract tests.

The contract was re-read from the official documentation on 2026-11-28:
https://api-docs.wisprflow.ai/rest_api_transcribe and
https://api-docs.wisprflow.ai/request_schema. Every case here uses mocked HTTP;
no key and no network are required.
"""

import asyncio
import base64
import io
import json
import math
import struct
import threading
import wave

import httpx
import pytest

from services.api.stt import (
    STTError,
    STTRequest,
    WisprSttAdapter,
    last_success,
    reset_success,
    transcribe,
)


def make_wav(seconds: float = 0.5, rate: int = 16000) -> bytes:
    buffer = io.BytesIO()
    with wave.open(buffer, "wb") as writer:
        writer.setnchannels(1)
        writer.setsampwidth(2)
        writer.setframerate(rate)
        frames = b"".join(
            struct.pack("<h", int(1200 * math.sin(2 * math.pi * 220 * index / rate)))
            for index in range(int(rate * seconds))
        )
        writer.writeframes(frames)
    return buffer.getvalue()


def encoded(seconds: float = 0.5) -> str:
    return base64.b64encode(make_wav(seconds)).decode("ascii")


def run_async(coro):
    """Run a coroutine in a fresh thread so no outer event loop is borrowed."""

    outcome = {}

    def runner():
        try:
            outcome["value"] = asyncio.run(coro)
        except BaseException as exc:  # noqa: BLE001 - re-raised below
            outcome["error"] = exc

    thread = threading.Thread(target=runner)
    thread.start()
    thread.join()
    if "error" in outcome:
        raise outcome["error"]
    return outcome["value"]


def call(handler, api_key="test-key", request=None):
    """Run the adapter against a mocked transport and return its result."""

    async def go():
        client = httpx.AsyncClient(transport=httpx.MockTransport(handler))
        try:
            adapter = WisprSttAdapter(api_key=api_key, client=client)
            return await adapter.transcribe(
                request or STTRequest(encoded(), "hi", ["SBI", "Kisan Credit Card"])
            )
        finally:
            await client.aclose()

    return run_async(go())


def test_request_matches_the_documented_schema():
    seen = {}

    async def handler(request):
        seen["url"] = str(request.url)
        seen["auth"] = request.headers["authorization"]
        seen["content_type"] = request.headers["content-type"]
        seen["body"] = json.loads(request.content)
        return httpx.Response(200, json={"text": "haan", "detected_language": "hi"})

    call(handler)
    body = seen["body"]
    assert seen["url"] == "https://platform-api.wisprflow.ai/api/v1/dash/api"
    assert seen["auth"] == "Bearer test-key"
    assert seen["content_type"].startswith("application/json")
    assert body["audio"] == encoded()
    assert body["language"] == ["hi"]
    assert body["context"]["app"] == {"type": "other"}
    assert body["context"]["dictionary_context"] == ["SBI", "Kisan Credit Card"]
    assert body["context"]["textbox_contents"] == {
        "before_text": "",
        "selected_text": "",
        "after_text": "",
    }
    # `properties` is deprecated; the context schema is the supported one.
    assert "properties" not in body


def test_multiple_language_candidates_are_sent_as_an_array():
    seen = {}

    async def handler(request):
        seen["body"] = json.loads(request.content)
        return httpx.Response(200, json={"text": "ok"})

    request = STTRequest(encoded(), None)
    request.language = ["hi", "bn"]
    call(handler, request=request)
    assert seen["body"]["language"] == ["hi", "bn"]


def test_omitting_language_lets_the_provider_autodetect():
    seen = {}

    async def handler(request):
        seen["body"] = json.loads(request.content)
        return httpx.Response(200, json={"text": "ok"})

    call(handler, request=STTRequest(encoded()))
    assert seen["body"]["language"] == []


def test_success_parses_the_documented_response_and_marks_readiness():
    reset_success()

    async def handler(request):
        return httpx.Response(
            200,
            json={
                "id": "550e8400-e29b-41d4-a716-446655440000",
                "text": "SBI mein paanch hazaar jama karna hai",
                "detected_language": "hi",
                "total_time": 432,
                "generated_tokens": 9,
            },
        )

    async def go():
        client = httpx.AsyncClient(transport=httpx.MockTransport(handler))
        try:
            adapter = WisprSttAdapter(api_key="test-key", client=client)

            class Chain:
                name = "wispr_api"

                async def transcribe(self, request):
                    return await adapter.transcribe(request)

            return await transcribe(
                STTRequest(encoded(), "hi"),
                adapters={"wispr_api": Chain()},
                order=["wispr_api"],
            )
        finally:
            await client.aclose()

    result = run_async(go())
    assert result["adapter"] == "wispr_api"
    assert result["text"].startswith("SBI")
    assert result["detected_language"] == "hi"
    assert result["error_code"] is None
    assert last_success("wispr_api") is not None
    # Stable shape for the browser: per-attempt and total latency metadata.
    assert isinstance(result["latency_ms"], int)
    assert isinstance(result["total_latency_ms"], int)
    assert result["attempts"][0]["adapter"] == "wispr_api"
    assert result["attempts"][0]["error"] is None
    reset_success()


@pytest.mark.parametrize(
    "status, code",
    [
        (400, "provider_error"),
        (401, "unauthorized"),
        (403, "unauthorized"),
        (413, "too_large"),
        (422, "unsupported_language"),
        (429, "rate_limited"),
        (500, "provider_error"),
    ],
)
def test_http_status_codes_map_to_normalized_errors(status, code):
    secret_body = "upstream detail that must not leak sk-live-123"

    async def handler(request):
        return httpx.Response(status, json={"detail": secret_body})

    with pytest.raises(STTError) as error:
        call(handler)
    assert error.value.code == code
    assert "sk-live-123" not in str(error.value)
    assert secret_body not in str(error.value)


def test_provider_400_for_an_invalid_key_is_normalized_to_unauthorized():
    async def handler(request):
        return httpx.Response(400, json={"detail": "Incorrect API key provided"})

    with pytest.raises(STTError) as error:
        call(handler)
    assert error.value.code == "unauthorized"


def test_timeout_is_normalized():
    async def handler(request):
        raise httpx.ReadTimeout("slow")

    with pytest.raises(STTError) as error:
        call(handler)
    assert error.value.code == "timeout"


def test_transport_error_is_normalized():
    async def handler(request):
        raise httpx.ConnectError("offline")

    with pytest.raises(STTError) as error:
        call(handler)
    assert error.value.code == "provider_error"


def test_malformed_response_is_normalized():
    async def handler(request):
        return httpx.Response(200, content=b"<html>not json</html>")

    with pytest.raises(STTError) as error:
        call(handler)
    assert error.value.code == "provider_error"


def test_empty_text_is_returned_empty_not_invented():
    async def handler(request):
        return httpx.Response(200, json={"text": "   ", "detected_language": "hi"})

    result = call(handler)
    assert result["text"] == ""
    assert result["adapter"] == "wispr_api"


def test_missing_key_never_calls_the_provider():
    called = []

    async def handler(request):
        called.append(True)
        return httpx.Response(200, json={"text": "should not happen"})

    with pytest.raises(STTError) as error:
        call(handler, api_key="")
    assert error.value.code == "missing_key"
    assert called == []


def test_invalid_audio_is_rejected_before_the_request():
    called = []

    async def handler(request):
        called.append(True)
        return httpx.Response(200, json={"text": "x"})

    with pytest.raises(STTError) as error:
        call(handler, request=STTRequest("not-base64", "hi"))
    assert error.value.code == "invalid_audio"
    assert called == []
