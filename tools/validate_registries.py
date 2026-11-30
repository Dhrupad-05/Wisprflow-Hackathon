"""Validate registries end to end: IDs, URLs, allow-lists, sensitivity, locale packs.

The validator is deliberately strict: a bad registry entry must fail before the
app can route to it. It never makes a network request.
"""

import json
import re
from pathlib import Path
from urllib.parse import urlparse

ROOT = Path(__file__).resolve().parents[1]
REGISTRIES = ROOT / "packages/registries"
PORTALS = REGISTRIES / "portals"
PROMPTS = ROOT / "packages/i18n/prompts"
MOCK = ROOT / "apps/mock-portals"
REQUIRED_PROMPT_KEYS = ("greeting", "confirm", "sensitive", "end_words")
SENSITIVE_NAME = re.compile(
    r"account|aadhaar|aadhar|\bpan\b|\bcard\b|otp|passcode|\bpin\b|password|cvv|cvc|upi",
    re.IGNORECASE,
)


def load(path: Path):
    return json.loads(path.read_text(encoding="utf-8"))


def _host_allowed(url: str, domains: list[str]) -> bool:
    parsed = urlparse(url)
    if parsed.scheme != "https" or not parsed.hostname:
        return False
    host = parsed.hostname.lower()
    return any(host == domain or host.endswith("." + domain) for domain in domains)


def _mock_page(mock_url: str) -> Path:
    path = mock_url.removeprefix("/mock/").strip("/")
    return MOCK / (path.replace("/", "-") + ".html")


def _site_errors(label: str, entry: dict) -> list[str]:
    errors = []
    domains = entry.get("allowed_domains") or []
    url = entry.get("official_url")
    if url is None:
        # An unverified destination must say so; never a guessed URL.
        if not str(entry.get("notes") or "").strip():
            errors.append(f"{label}: no official_url and no notes explaining why")
        return errors
    if not _host_allowed(url, domains):
        errors.append(f"{label}: official_url is not HTTPS on its allowed_domains")
    mock = entry.get("mock_url")
    if mock:
        if not (mock.startswith("/") and not mock.startswith("//")):
            errors.append(f"{label}: mock_url must be a same-origin path")
        elif not _mock_page(mock).exists():
            errors.append(f"{label}: mock page {_mock_page(mock).name} is missing")
    if entry.get("fillable") and not mock:
        errors.append(f"{label}: fillable=true requires a local mock_url")
    return errors


def validate() -> list[str]:
    errors: list[str] = []
    intents = load(REGISTRIES / "intents.json")
    domains = {item["id"]: item for item in intents["domains"]}
    services = {service for item in domains.values() for service in item["services"]}
    banks = load(REGISTRIES / "banks.json")
    schemes = load(REGISTRIES / "schemes.json")

    for label, entries in (("banks", banks), ("schemes", schemes)):
        ids = [entry.get("id") for entry in entries]
        if len(ids) != len(set(ids)):
            errors.append(f"duplicate {label} id")
        for entry in entries:
            if not entry.get("id") or not entry.get("name"):
                errors.append(f"{label}: entry without id/name")
                continue
            errors.extend(_site_errors(f"{label}:{entry['id']}", entry))
            for alias in entry.get("aliases", []):
                if not isinstance(alias, str) or not alias.strip():
                    errors.append(f"{label}:{entry['id']}: blank alias")

    portal_ids = set()
    for path in sorted(PORTALS.glob("*.json")):
        portal = load(path)
        pid = portal.get("id")
        if not pid:
            errors.append(f"{path.name}: missing id")
        elif pid in portal_ids:
            errors.append(f"{path.name}: duplicate portal id {pid}")
        portal_ids.add(pid)
        if portal.get("domain") not in domains:
            errors.append(f"{path.name}: unknown domain")
        if portal.get("service") not in services:
            errors.append(f"{path.name}: unknown service")
        errors.extend(_site_errors(f"{path.name}", portal))
        field_ids = [field.get("id") for field in portal.get("fields", [])]
        if len(field_ids) != len(set(field_ids)):
            errors.append(f"{path.name}: duplicate field id")
        if portal.get("fillable") and not portal.get("fields"):
            errors.append(f"{path.name}: fillable portal without fields")
        for field in portal.get("fields", []):
            labels = field.get("labels", {})
            ui_codes = {
                item["code"]
                for item in load(REGISTRIES / "locales.json")
                if item.get("ui")
            }
            lacking = ui_codes - set(labels)
            if lacking:
                errors.append(f"{path.name}:{field.get('id')}: missing {sorted(lacking)}")
            if SENSITIVE_NAME.search(str(field.get("id", ""))) and not field.get("sensitive"):
                errors.append(
                    f"{path.name}:{field.get('id')}: financial/identity field must be sensitive"
                )
            if field.get("sensitive") and field.get("voice_allowed"):
                errors.append(f"{path.name}:{field.get('id')}: sensitive field cannot allow voice")

    locales = load(REGISTRIES / "locales.json")
    codes = [item.get("code") for item in locales]
    if len(codes) != len(set(codes)):
        errors.append("locales: duplicate code")
    for item in locales:
        code = item.get("code")
        if not code or not re.fullmatch(r"[a-z]{2,3}", code):
            errors.append(f"locales: invalid code {code!r}")
            continue
        if not item.get("stt"):
            errors.append(f"locales:{code}: no STT codes")
        tts = item.get("tts")
        if tts is not None and not str(tts).startswith("browser:"):
            errors.append(f"locales:{code}: tts must be browser:<tag> or null")
        pack = PROMPTS / f"{code}.json"
        if item.get("ui"):
            if not pack.exists():
                errors.append(f"locales:{code}: ui=true but no prompt pack")
                continue
            prompts = load(pack)
            for key in REQUIRED_PROMPT_KEYS:
                if key not in prompts:
                    errors.append(f"{code}: missing prompt {key}")
            if not isinstance(prompts.get("end_words"), list) or not prompts.get("end_words"):
                errors.append(f"{code}: end_words must be a non-empty list")
    for code in sorted(PROMPTS.glob("*.json")):
        if code.stem not in codes:
            errors.append(f"prompt pack {code.name} has no locale registry entry")
    return errors


if __name__ == "__main__":
    problems = validate()
    if problems:
        raise SystemExit("\n".join(problems))
    portals = len(list(PORTALS.glob("*.json")))
    print(
        f"Registry validation passed: {portals} portals, "
        f"{len(load(REGISTRIES / 'banks.json'))} banks, "
        f"{len(load(REGISTRIES / 'schemes.json'))} schemes, "
        f"{len(load(REGISTRIES / 'locales.json'))} locales."
    )
