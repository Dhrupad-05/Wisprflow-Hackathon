"""Locale capability registry.

Three capabilities are tracked separately and never conflated:

* ``stt`` - ISO 639-1 codes the configured speech engines accept.
* ``ui``  - a reviewed prompt pack exists (``packages/i18n/prompts/<code>.json``).
* ``tts`` - a read-aloud voice exists; ``browser:<tag>`` means the client must
  provide that voice, ``null`` means read-aloud is unavailable for the locale.

A locale is only "fully supported" when all three exist and were tested.
"""

from __future__ import annotations

import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
LOCALES_FILE = ROOT / "packages/registries/locales.json"
PROMPTS = ROOT / "packages/i18n/prompts"

REQUIRED_PROMPT_KEYS = ("greeting", "confirm", "sensitive", "end_words")


def _registry() -> list[dict]:
    try:
        data = json.loads(LOCALES_FILE.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return []
    return [item for item in data if isinstance(item, dict) and item.get("code")]


def prompt_pack(code: str) -> dict | None:
    path = PROMPTS / f"{code}.json"
    if not path.exists():
        return None
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return None
    return data if isinstance(data, dict) else None


def reviewed_locale(code: str) -> bool:
    """A locale is selectable in the UI only with a complete reviewed pack."""

    entry = next((item for item in _registry() if item["code"] == code), None)
    pack = prompt_pack(code)
    if not entry or not entry.get("ui") or not pack:
        return False
    return all(key in pack for key in REQUIRED_PROMPT_KEYS)


def reviewed_codes() -> list[str]:
    return [item["code"] for item in _registry() if reviewed_locale(item["code"])]


def stt_codes() -> list[str]:
    codes: list[str] = []
    for item in _registry():
        for code in item.get("stt") or []:
            if code not in codes:
                codes.append(code)
    return codes


def capabilities() -> dict:
    """Per-locale truth for the UI and the health endpoint."""

    locales = []
    for item in _registry():
        code = item["code"]
        tts = item.get("tts")
        ui = reviewed_locale(code)
        stt = bool(item.get("stt"))
        locales.append(
            {
                "code": code,
                "name": item.get("name", code),
                "stt": stt,
                "stt_codes": list(item.get("stt") or []),
                "ui": ui,
                "tts": tts,
                "read_aloud": "browser" if tts else "unavailable",
                "fully_supported": bool(stt and ui and tts),
                "selectable": ui,
                "notes": item.get("notes", ""),
            }
        )
    return {
        "stt": stt_codes(),
        "ui": reviewed_codes(),
        "tts": [item["code"] for item in locales if item["tts"]],
        "locales": locales,
        "note": (
            "Speech recognition, reviewed prompts and read-aloud are separate "
            "capabilities. A locale is fully supported only when all three exist."
        ),
    }
