"""Release gates: no-key startup, truthful health, mock-first policy, secret safety.

These tests encode the release-blocking rules in the PRD/TRD. They do not call
any live provider.
"""

import json
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from services.api import sites
from services.api.dialog import _summary
from services.api.main import app
from services.api.stt import record_success, reset_success

ROOT = Path(__file__).resolve().parents[1]
client = TestClient(app)
PROVIDER_KEYS = (
    "WISPR_API_KEY",
    "XAI_STT_API_KEY",
    "GEMINI_API_KEY",
    "XAI_LLM_API_KEY",
    "OPENROUTER_API_KEY",
    "XAI_FALLBACK_API_KEY",
    "XAI_TTS_API_KEY",
)


def clear_keys(monkeypatch):
    for key in PROVIDER_KEYS:
        monkeypatch.delenv(key, raising=False)


def test_app_boots_and_typed_flow_works_without_any_provider_key(monkeypatch):
    clear_keys(monkeypatch)
    page = client.get("/")
    assert page.status_code == 200
    assert "Bolo Sahayak" in page.text
    health = client.get("/v1/health").json()
    assert health["status"] == "ok"
    assert health["tts_providers"]["xai_tts"]["status"] == "unavailable"
    assert health["tts_providers"]["xai_tts"]["configured"] is False

    sid = client.post("/v1/session", json={"lang_hint": "hi"}).json()["session_id"]
    reply = client.post(
        "/v1/turn", json={"session_id": sid, "transcript": "मुझे राशन कार्ड चाहिए"}
    ).json()
    assert reply["state"] in {"FORM_FILLING", "NARROWING", "CONFIRMING_INTENT"}
    assert reply["prompt_text"].strip()


def test_health_distinguishes_configured_from_ready(monkeypatch):
    reset_success()
    monkeypatch.setenv("WISPR_API_KEY", "dummy-key-value")
    body = client.get("/v1/health").json()
    assert body["stt_providers"]["wispr_api"] == {
        "configured": True,
        "status": "configured",
        "last_success": None,
    }
    assert "wispr_api" not in body["stt_ready"]

    record_success("wispr_api", 1000.0)
    try:
        body = client.get("/v1/health").json()
        assert body["stt_providers"]["wispr_api"]["status"] == "ready"
        assert body["stt_providers"]["wispr_api"]["last_success"] == 1000.0
    finally:
        reset_success()


def test_stt_errors_keep_the_same_stable_shape():
    body = client.post("/v1/stt", json={"audio": "not-base64"}).json()
    assert set(body) >= {
        "text",
        "detected_language",
        "adapter",
        "error_code",
        "errors",
        "tried",
        "attempts",
        "latency_ms",
        "total_latency_ms",
        "server_engine_ready",
        "whisper",
    }
    assert body["adapter"] == "none"
    assert body["error_code"] == "invalid_audio"


def test_key_values_never_appear_in_health_or_errors(monkeypatch):
    monkeypatch.setenv("WISPR_API_KEY", "sk-live-super-secret")
    monkeypatch.setenv("XAI_TTS_API_KEY", "xai-live-super-secret")
    assert "sk-live-super-secret" not in client.get("/v1/health").text
    assert "xai-live-super-secret" not in client.get("/v1/health").text
    error = client.post("/v1/stt", json={"audio": "not-base64"}).json()
    assert "secret" not in json.dumps(error)


def test_demo_profile_is_mock_first_and_live_needs_two_opt_ins(monkeypatch):
    monkeypatch.delenv("DEMO_USE_MOCK", raising=False)
    monkeypatch.delenv("ALLOW_LIVE_SITES", raising=False)
    assert sites.site_mode() == "mock"
    demo = sites.resolve_site("deposit", "sbi")
    assert demo["url"] == "/mock/sbi/deposit"
    assert demo["mode"] == "fill"

    monkeypatch.setenv("DEMO_USE_MOCK", "false")
    assert sites.site_mode() == "mock", "one opt-in is not enough"

    monkeypatch.setenv("ALLOW_LIVE_SITES", "true")
    assert sites.site_mode() == "live"
    live = sites.resolve_site("deposit", "sbi")
    assert live["url"] == "https://sbi.bank.in"
    assert live["mode"] == "guide"


def test_fill_and_submit_are_positive_allowlisted_to_localhost_only():
    background = (ROOT / "apps/extension/background.js").read_text(encoding="utf-8")
    content = (ROOT / "apps/extension/content.js").read_text(encoding="utf-8")
    scan = (ROOT / "apps/extension/page-scan.js").read_text(encoding="utf-8")

    assert "const isMockOrigin" in background
    assert "(localhost|127\\.0\\.0\\.1)" in background
    assert "fill-not-mock-origin" in background
    assert "fill-not-mock-origin" in content
    assert "submit-not-mock-origin" in content
    assert "if (mockPage)" in background
    assert "mockPage" in background
    # Account numbers are identity data everywhere, including the scanner.
    assert "account" in scan
    assert "account" in content


def test_sensitive_values_are_never_stored_or_read_back():
    session = {
        "service": "deposit",
        "entities": {"bank": "sbi"},
        "filled_fields": {"account_no": "12345678901", "amount": 5000},
        "typed_fields": ["otp"],
    }
    summary = _summary(session)
    assert "12345678901" not in summary
    assert "otp typed by you" in summary


def test_locale_registry_separates_stt_ui_and_tts():
    body = client.get("/v1/locales").json()
    assert body["ui"] == ["en", "hi", "bn"]
    assert "ta" in body["stt"]
    assert "ta" not in body["ui"]
    tamil = next(item for item in body["locales"] if item["code"] == "ta")
    assert tamil["read_aloud"] == "unavailable"
    assert tamil["fully_supported"] is False
    assert tamil["selectable"] is False
    assert client.get("/i18n/ta.json").status_code == 404
    assert client.get("/i18n/bn.json").status_code == 200


def test_docker_compose_and_env_example_are_keyless_and_healthy():
    compose = (ROOT / "docker-compose.yml").read_text(encoding="utf-8")
    assert 'ports: ["8000:8000"]' in compose
    assert "healthcheck:" in compose
    assert "required: false" in compose
    assert "whisper-cache" in compose

    dockerfile = (ROOT / "services/api/Dockerfile").read_text(encoding="utf-8")
    assert "HEALTHCHECK" in dockerfile
    assert "--host\", \"0.0.0.0\"" in dockerfile

    example = (ROOT / ".env.example").read_text(encoding="utf-8")
    assert "[TEMPLATE]" not in example
    assert "DEMO_USE_MOCK=true" in example
    for line in example.splitlines():
        if "=" in line and not line.startswith("#"):
            key, value = line.split("=", 1)
            if key.endswith("_API_KEY"):
                assert value.strip() == "", f"{key} must stay empty in .env.example"


def test_session_wipe_removes_every_field():
    sid = client.post("/v1/session", json={"lang_hint": "en"}).json()["session_id"]
    client.post("/v1/turn", json={"session_id": sid, "transcript": "deposit"})
    assert client.post(f"/v1/session/{sid}/wipe").json() == {"wiped": True}
    assert client.get(f"/v1/session/{sid}/log").status_code == 404
    assert client.post(
        "/v1/turn", json={"session_id": sid, "transcript": "deposit"}
    ).status_code == 404


def test_registry_validator_passes():
    import subprocess
    import sys

    result = subprocess.run(
        [sys.executable, "tools/validate_registries.py"],
        cwd=ROOT,
        capture_output=True,
        text=True,
    )
    assert result.returncode == 0, result.stderr
    assert "Registry validation passed" in result.stdout


@pytest.mark.parametrize("value", ["/mock/sbi/deposit", "/mock/x"])
def test_local_mock_urls_are_same_origin_paths(value):
    assert sites.is_local_mock_url(value)


@pytest.mark.parametrize(
    "value", ["//evil.example/mock", "https://evil.example/mock", "mock/x", ""]
)
def test_remote_mock_urls_are_rejected(value):
    assert not sites.is_local_mock_url(value)
