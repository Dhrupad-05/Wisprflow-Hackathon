"""Opt-in live Wispr REST smoke test.

Runs only when ``WISPR_API_KEY`` is set in the server environment. It sends one
synthetic tone, prints no key and no transcript, and never writes audio to disk.

    python scripts/wispr_smoke.py

Exit codes: 0 = HTTP 200 contract verified, 1 = provider/normalized failure,
2 = not run because the key is absent.
"""

import asyncio
import base64
import io
import math
import os
import struct
import sys
import wave
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from services.api.stt import STTError, STTRequest, WisprSttAdapter  # noqa: E402


def tone(seconds: float = 1.0, rate: int = 16000) -> str:
    buffer = io.BytesIO()
    with wave.open(buffer, "wb") as writer:
        writer.setnchannels(1)
        writer.setsampwidth(2)
        writer.setframerate(rate)
        writer.writeframes(
            b"".join(
                struct.pack("<h", int(900 * math.sin(2 * math.pi * 220 * i / rate)))
                for i in range(int(rate * seconds))
            )
        )
    return base64.b64encode(buffer.getvalue()).decode("ascii")


async def main() -> int:
    if not os.getenv("WISPR_API_KEY", "").strip():
        print("NOT RUN: WISPR_API_KEY is not set; no live request was made.")
        return 2
    adapter = WisprSttAdapter()
    request = STTRequest(tone(), "en", ["SBI", "PM-KISAN"])
    try:
        result = await adapter.transcribe(request)
    except STTError as exc:
        # Never print the key or the provider body.
        print(f"FAIL: normalized provider error: {exc.code}")
        return 1
    print(
        "OK: HTTP 200 with the documented shape "
        f"(text_length={len(result['text'])}, "
        f"detected_language={result.get('detected_language')})."
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(asyncio.run(main()))
