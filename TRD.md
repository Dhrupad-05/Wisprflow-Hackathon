# Bolo Sahayak — Technical Requirements Document (TRD)

**Document status:** Target architecture and engineering acceptance specification  
**Date:** 28 November 2026  
**Existing implementation:** Python FastAPI + static ES-module browser client + optional MV3 extension  
**Default application port:** 8000

---

## 1. Technical summary

Bolo Sahayak should preserve the current simple operational shape unless testing proves it inadequate: one FastAPI process serves the web client, API, i18n assets, and local demo portals. The browser records speech, converts it into mono 16 kHz PCM16 WAV, and posts base64 audio to `/v1/stt`. The server selects a speech provider using an ordered adapter chain; Wispr Flow REST is the preferred cloud adapter when configured, with a no-secret local/typed fallback. The transcript moves into a session-bound deterministic dialog state machine, optional structured LLM routing, registry-based site resolution, and a safe action response. A separate TTS layer reads assistant text aloud.

The architecture is **not** a banking transaction agent. Real portals are approved navigation/coaching targets only. Automatic field fill and submit must be constrained to local mock portals.

## 2. Current codebase map and responsibility boundaries

| Path | Current responsibility | Engineering guidance |
|---|---|---|
| `run.py` | Local Uvicorn launcher on loopback | Keep local-only binding for local development; container must bind `0.0.0.0`. |
| `services/api/main.py` | FastAPI app, static routes, session API, STT/TTS endpoints, health | Keep HTTP boundary thin; validate request bodies, size limits, origin, and errors. |
| `services/api/dialog.py` | Stateful routing, narrowing, form lifecycle, validation, readback, actions | Keep state transitions explicit and covered by table-driven tests. |
| `services/api/entities.py` | Amount, digits, bank/scheme/entity parsing, language detection | Keep parsing deterministic for critical values; avoid relying solely on LLM. |
| `services/api/router.py` | Deterministic fallback intent routing | Registry-backed classifier; always return safe fallback/clarification. |
| `services/api/llm_router.py` | Provider-neutral optional structured LLM routing | Treat user utterances as untrusted data; validate strict schema; LLM cannot invent URLs/actions. |
| `services/api/stt.py` | Wispr, local Whisper, optional xAI, browser marker, and text STT adapters | Preserve the normalized adapter interface; fix documentation drift and add live diagnostics. |
| `services/api/tts.py` | Optional xAI TTS proxy | Pluggable TTS abstraction; Wispr must not be represented as TTS. |
| `services/api/sites.py` | Registry-only destination resolver and HTTPS domain checks | Enforce mock-only form automation and read-only real-site behavior. |
| `services/api/page_map.py` | Map visible DOM field schemas to registry labels/sensitivity | Never transmit field values; unknown fields default sensitive/read-only. |
| `services/api/security.py` | HTTP security middleware, request controls, masked logging | Extend with authenticated session ownership, CSRF/origin rules, and safe observability. |
| `apps/web/audio.js` / `audio-worklet.js` | Browser microphone capture and PCM/WAV conversion | Validate browser compatibility, resampling accuracy, and mic lifecycle. |
| `apps/web/app.js` | Main browser UX, STT/turn/TTS orchestration, endpointing integration | Split modules as needed without breaking simple no-build start. |
| `apps/web/index.html` / `styles.css` | Main screen and responsive interaction | Voice-first, accessible, large controls. |
| `packages/voice/*` | VAD, endpointing, barge-in | Maintain deterministic fake-clock tests. |
| `packages/registries/*` | Bank, scheme, intent, and portal metadata | Single source of truth; validate with JSON schema and route consistency. |
| `packages/i18n/*` | Localized prompts and UI strings | Replace fixed three-language assumption with locale registry and support matrix. |
| `apps/mock-portals/*` | Local portal replicas and trusted parent bridge | Only local mock origins can accept automated fill/submit. |
| `apps/extension/*` | Chromium MV3 side panel, form scanning, floating assistant, safe field guidance | Tighten host scope and field classification; do not fill live financial/identity data. |
| `tools/*` | Registry validation, extension allow-list generation, icons, evaluation | Make asset generation and validation part of CI/container build. |
| `tests/*` / `tests/eval/*` | Unit, integration, browser, security, and NLU tests | Ensure all acceptance gates are runnable in a clean Python 3.11 environment. |

## 3. Target system architecture

### 3.1 Logical flow

```mermaid
flowchart TD
    U[User speaks or taps] --> C[Browser capture / endpointing / VAD]
    C --> WAV[Mono PCM16 16 kHz WAV]
    WAV --> STTAPI[POST /v1/stt]
    STTAPI --> W[Wispr Flow REST adapter]
    W -->|no key / error / timeout / empty| FB[Local STT or explicit typed fallback]
    W -->|transcript| NLU[Language + intent/entity parsing]
    FB --> NLU
    NLU --> D[Session dialog state machine]
    D -->|needs clarification| Q[Localized spoken question]
    D -->|route ready| REG[Registry resolver]
    REG --> SAFE[Domain + portal policy enforcement]
    SAFE -->|official portal| GUIDE[Read-only guide mode]
    SAFE -->|local mock| FORM[Mock form interaction]
    FORM --> VAL[Validate + read back]
    VAL --> CONF[Explicit user confirmation]
    CONF -->|approved mock only| SUB[Submit mock action]
    CONF -->|secret/authentication| OWN[User enters directly in trusted portal UI]
    Q --> TTS[Separate TTS capability]
    GUIDE --> TTS
    FORM --> TTS
    VAL --> TTS
```

### 3.2 Trust boundaries

- Browser app and extension are untrusted clients. They never hold provider organization keys.
- FastAPI is the orchestration boundary and holds server-side provider secrets only.
- Wispr Flow receives only raw audio required for transcription plus minimal language/dictionary context. Do not send account number, Aadhaar, OTP, PIN, password, CVV, or field values as text context.
- LLM provider receives only minimum route/query text after sensitive-data filtering. It cannot authorize actions or resolve arbitrary URLs.
- Official bank/government domains are external trust boundaries. The app may open them and guide read-only; it cannot submit actions or fill sensitive data.
- Local mock portals are isolated test destinations; only these may accept synthetic automatic field fills and submit commands.

## 4. Wispr Flow integration

### 4.1 Recommended MVP transport: server-side REST

Use Wispr Flow REST transcription with an organization API key held only by FastAPI.

- Base URL: `https://platform-api.wisprflow.ai/api/v1/dash`
- Endpoint: `POST https://platform-api.wisprflow.ai/api/v1/dash/api`
- Header: `Authorization: Bearer <WISPR_API_KEY>`
- Header: `Content-Type: application/json`
- Body requires `audio`, a base64-encoded 16 kHz WAV recording.
- `language` is an optional array of ISO 639-1 language codes. When the user has explicitly selected one supported language, pass that code. When the user is code-mixing or language is unknown, evaluate omitting it to allow provider autodetection; do not force a guessed language.
- `context` is optional and should contain only safe dictionary hints (e.g. scheme/bank names) and minimal app metadata. Never include sensitive field values.
- Success response: `{id, text, detected_language, total_time, generated_tokens}`.
- Documented constraints: maximum 25 MB or six minutes of audio. Enforce stricter app limits suitable for normal short turns.

### 4.2 Existing implementation status

The current `WisprSttAdapter` in `services/api/stt.py` already sends the bearer token, base64 audio, language array, and a `context` object to the documented default REST URL. The default STT chain puts `wispr_api` first. A test uses mocked HTTP and checks the request URL/header/body and the expected response fields.

What is not yet proven: a real API key authenticated successfully and transcribed a real Bengali/Hindi/code-mixed recording. A configured key in `/v1/health` currently proves only that an environment variable is non-empty, not that the provider is reachable or authorized.

### 4.3 Required improvements

1. Make Wispr configuration explicit and validated (`WISPR_API_KEY`, `WISPR_API_URL`, `WISPR_TIMEOUT_SECONDS`, optional language configuration, request cap).
2. Distinguish `configured`, `reachable`, and `last_success` in health/diagnostics. Do not send a paid transcription request as a health check.
3. Record provider name, latency, normalized error code, detected language, and transcript length; never raw audio, raw transcript, secret, or sensitive values.
4. Normalize HTTP/network errors: missing key, unauthorized, rate limited, bad request, invalid audio, too large, unsupported language, timeout, provider unavailable, malformed response, empty transcript.
5. Add bounded retry only for safe transient errors; avoid duplicate billed transcription on ambiguous timeouts unless provider request idempotency is documented.
6. Add configurable fallback order. `wispr_api` should be first when configured. A local no-secret engine can be the fallback; typed input remains available always.
7. Ensure `WISPR_API_KEY` never enters app JS, manifest, extension storage, client request payloads, source map, logs, or docs beyond placeholder references.
8. Add a manual live integration script guarded by explicit opt-in and environment key. It must never run in default CI or store its test audio/transcript in the repository.
9. Keep the STT interface provider-neutral so another service can be selected without changing dialog code.

### 4.4 REST versus WebSocket

REST is the right first integration for the existing capture model: the browser already stops a short recording at an endpoint and posts one WAV clip. Wispr WebSocket is a streaming path with audio packets, equal packet durations, packet sequence/commit semantics, and partial/final server messages. Do not add WebSocket merely to claim lower latency; implement it only after a measured product requirement and a documented client-auth/token design. Never put the long-lived organization key in browser-visible URL query strings.

## 5. Speech/audio pipeline

### 5.1 Browser capture

- Request microphone only after user action and consent.
- Capture mono audio; resample to 16 kHz; produce PCM16 WAV in memory.
- Validate duration, RMS/silence, MIME/codec, and byte size before API call.
- Enforce max payload <=25 MB; proposed product limit is much smaller (e.g. 20–30 seconds per utterance) and configurable.
- Release media tracks after capture/transcription/fallback; do not create concurrent recognizers.
- Add device selection, microphone test, permission-state help, and visible live-level meter.

### 5.2 Endpointing and silence

Implement tunable, per-field thresholds:

| Speech intent / field | Default post-speech pause | Behavior |
|---|---:|---|
| yes/no, short choice | ~1.2 s | provisional transcript then read back if needed |
| name, village, amount | ~2.5 s | wait longer to reduce mid-sentence truncation |
| long digit sequence | ~3.0 s | do not cut off grouped digits |
| slow-speaker mode | configurable multiplier, baseline 1.5× | longer silence window |

An explicit localized end word may close an utterance. Pause only triggers transcript finalization/readback, never an action approval. Low-confidence speech must be re-asked. Tests must fake time; no flaky sleeps.

### 5.3 STT request/response contract

Internal canonical request:

```json
{
  "audio": "<base64-encoded-16khz-wav>",
  "language": "bn",
  "dictionary_context": ["PM-KISAN", "Kisan Credit Card", "SBI"]
}
```

Internal response:

```json
{
  "text": "Ami chashi, amar loan lagbe",
  "detected_language": "bn",
  "adapter": "wispr_api",
  "error_code": null,
  "errors": [],
  "tried": ["wispr_api"],
  "latency_ms": 0
}
```

`latency_ms` above is illustrative. Do not return provider-specific raw error bodies to the browser. `language` should be optional/nullable so automatic detection can be selected where appropriate.

## 6. Language, translation, and TTS architecture

These must be modeled as three independently testable capability services.

### 6.1 Locale registry

Create one canonical locale registry, for example `packages/i18n/languages.json`, containing:

- `code` (ISO 639-1 where applicable) and locale tag where needed (e.g. `bn-IN`).
- Endonym and localized language name.
- `wispr_stt_supported` state (`verified`, `unverified`, `unsupported`) and source verification date.
- `ui_pack_status` (`complete`, `partial`, `missing`, `human_review_needed`).
- `tts_provider`, `voice_id`, `tts_status`, and tested device/provider list.
- Numeric/date/currency formatting rules and end-of-utterance words.
- Reviewer and review date for translations/pronunciation.

Do not infer TTS capability from STT capability. The published API request schema permits ISO 639-1 codes but does not itself enumerate every supported language. Populate verified values from the current provider source and integration results; retain an operator-editable list for the account.

### 6.2 TTS adapter interface

Define a normalized service such as:

```python
class TTSProvider:
    async def synthesize(self, text: str, locale: str, voice: str | None = None) -> AudioResult:
        ...
```

Provider choices may include:

- Existing optional xAI TTS adapter (verify current endpoint/contract and key policy separately).
- Browser `SpeechSynthesis` as local fallback where the target device exposes a suitable voice.
- A separately evaluated local TTS engine for the pilot locales if licensing, package size, CPU performance, and quality permit.

`/v1/tts` should return a clear status when no usable voice exists; it must not claim success with empty audio. The client should select and announce its fallback explicitly.

### 6.3 Translation and prompt packs

- Store approved English/Hindi/Bengali UI and field prompts in version-controlled locale packs.
- Add new locale packs only after native-speaker review for financial, scheme, and security language.
- Do not dynamically translate OTP/PIN/security prompts into ambiguous instructions.
- Include tests asserting every locale has all required message keys or is correctly marked partial.

## 7. NLU, routing, and dialog engine

### 7.1 Routing pipeline

1. Normalize Unicode/transliteration conservatively; retain original transcript only in volatile memory for the active turn.
2. Detect language or honor the explicit selection, including code-mix metadata.
3. Extract safe entities: service intent, bank, scheme, district, amount, date, and user-stated task.
4. Classify route using deterministic registry-backed rules first; optionally consult a schema-constrained LLM for ambiguous cases.
5. Validate any model output against allowed intent IDs, bank/scheme IDs, portal IDs, and confidence thresholds.
6. Ask clarification when uncertainty or safety risk exceeds threshold.
7. Resolve the target URL only from the registry.

### 7.2 Structured intent schema

```json
{
  "domain": "banking",
  "intent": "deposit",
  "bank_id": "sbi",
  "scheme_id": null,
  "portal_id": "sbi_deposit_mock",
  "confidence": 0.94,
  "needs_clarification": false,
  "clarifying_question_id": null,
  "entities": {
    "amount": 5000,
    "currency": "INR"
  }
}
```

This schema is illustrative. Critical values must be parsed/validated deterministically after model output. Amount and identity/financial digits must not be guessed by the LLM.

### 7.3 Session state machine

Maintain explicit states for at least:

- `IDLE`
- `ROUTING`
- `NARROWING`
- `PRIVACY_CHECK`
- `PORTAL_OPEN`
- `FORM_FILLING`
- `AWAITING_USER_SECRET`
- `CONFIRMING_FIELD`
- `REVIEW_SUMMARY`
- `CONFIRMING_FINAL_ACTION`
- `SUBMITTED_MOCK`
- `CANCELLED`
- `ERROR`

Store the state transition, current registry IDs, non-sensitive confirmed values, pending field, and session expiry. Treat route changes as explicit transitions; reset any pending field that belongs only to the old service. Enforce illegal transitions server-side.

### 7.4 Correction and confirmation semantics

- “Yes” must advance exactly one pending confirmation.
- “No” must re-ask or return to a clear correction state.
- “Yes, but 40,000” is a correction, not an approval.
- A pause or low-confidence result never confirms.
- Confirmation is tied to a specific value and version. Any edit invalidates earlier confirmation.
- Final Bolo approval can trigger only a local mock submit. A live site requires its own user-controlled action/authentication.

## 8. Forms, portal mapping, and extension

### 8.1 Registry schema

Each field should declare:

- Stable ID, data type, required flag, locale labels, help text, and options.
- Parser and validator IDs (not executable code from JSON).
- `sensitivity` class: `public`, `personal`, `financial`, `authentication`.
- `capture_policy`: `voice_allowed`, `tap_or_type_only`, `never_collect`.
- `fill_policy`: `mock_only`, `never_auto_fill`, `read_only`.
- Selector candidates and page version/fingerprint.
- Field masking policy and readback policy.

Unknown fields must default to `sensitivity=authentication` or at least “sensitive/read-only” until reviewed. Account number must never have `sensitive:false` by default.

### 8.2 DOM scan

The extension may transmit only visible field schema metadata (labels, type, options, selector ID, sensitivity); it must not transmit input values, passwords, or hidden DOM content. Field mapping uses registry metadata and a server-side page-map function.

If field matching is ambiguous or the page differs from the tested page fingerprint, stop filling and switch to read-only guide mode.

### 8.3 Action allow-list

Define separate actions and enforce at both server and client:

- `OPEN_SITE`: registry URL, HTTPS, allow-listed.
- `HIGHLIGHT_FIELD`: allowed to guide user on approved page.
- `FILL_MOCK_FIELD`: local mock origin only and non-sensitive field only.
- `FOCUS_USER_SECRET`: focus the field without reading or extracting its value.
- `SHOW_REVIEW`: masked values only.
- `SUBMIT_MOCK`: local mock origin only, explicit final confirmation, CSRF/source check.

Do not use generic `FILL_FIELD` or `SUBMIT` on real-world sites. An allowed domain is not equivalent to an allowed automation target.

### 8.4 Current extension risk to resolve

Current `apps/extension/content.js` denies several obvious sensitive types but its pattern does not reliably include account numbers; the current SBI deposit registry declares `account_no` as non-sensitive. The background restricts submit to localhost, but field-fill messages are not uniformly restricted to mock origins. Replace this with positive mock-origin enforcement for every auto-fill action and sensitivity by registry plus DOM heuristic. Live official domains must be guide-only.

## 9. Backend API design

Maintain same-origin APIs unless deployment architecture requires a documented change.

| Endpoint | Method | Purpose | Key requirements |
|---|---|---|---|
| `/healthz` | GET | Minimal liveness/health | no secrets; fast response |
| `/v1/health` | GET | Provider and capability status | distinguish configured vs ready vs loading; redact provider config |
| `/v1/session` | POST | Create conversation session | locale, consent, privacy mode; return session ID and first prompt |
| `/v1/turn` | POST | Process transcript and dialog event | validate session; typed/voice/tap trigger; one transition per turn |
| `/v1/stt` | POST | Convert WAV audio to text | body size/duration caps; provider chain; no raw audio logging |
| `/v1/tts` | POST | Synthesize assistant response | locale capability; size/text cap; return media type and provider status |
| `/v1/page/fields` | POST | Map public form schema to registry | never accept field values; unknown fields sensitive |
| `/v1/portals/{portal_id}` | GET | Return approved schema/metadata | registry only |
| `/v1/session/{sid}/log` | GET | Safe event history | masked only; access control required outside demo |
| `/v1/session/{sid}/wipe` | POST | Delete session | immediate and idempotent |
| `/mock/*` | GET | Local demo portals | explicit demo-only route family |

### Required STT request schema

```json
{
  "audio": "base64-wav",
  "language": "bn",
  "dictionary_context": ["Kisan Credit Card", "PM-KISAN"]
}
```

### Required STT response schema

```json
{
  "text": "",
  "detected_language": "bn",
  "adapter": "wispr_api",
  "error_code": null,
  "errors": [],
  "tried": ["wispr_api"],
  "latency_ms": 0
}
```

Do not leak detailed upstream error text or credentials. Return an actionable, localized client message while keeping normalized diagnostics server-side.

### API hardening

- Pydantic request models with explicit field constraints.
- Rate limit by session/client/IP and provider spend budget; current rate-limit defaults must be reviewed before public deployment.
- Strict same-origin browser policy; validate extension origins separately and narrowly.
- `Cache-Control: no-store` on session and audio endpoints.
- CSRF protection for actions; never rely only on CORS.
- Session identifier must be unguessable and bound to client context; current in-memory session map is demo-only and not horizontally scalable.
- Add session store interface (in-memory for demo, Redis/DB only if required) with TTL and explicit deletion semantics.
- Do not store raw transcripts or secrets in log events.

## 10. Environment configuration

`.env.example` must be complete, non-secret, and safe to copy. Empty provider values must not block boot.

Recommended variables:

| Variable | Meaning | Default behavior |
|---|---|---|
| `APP_ENV` | demo/staging/production | demo |
| `PORT` | HTTP port | 8000 |
| `DEMO_USE_MOCK` | Force registry mock destinations for demo | `true` in demo; explicit opt-in required otherwise |
| `WISPR_API_KEY` | Server-side org key | empty; Wispr adapter skipped |
| `WISPR_API_URL` | REST endpoint | documented default endpoint |
| `WISPR_TIMEOUT_SECONDS` | Upstream timeout | bounded, e.g. 20s |
| `WISPR_MAX_AUDIO_BYTES` | Application audio cap | less than provider 25 MB maximum |
| `STT_ORDER` | Ordered adapters | Wispr first when configured, local/typed fallback |
| `WHISPER_ENABLED` | Local STT availability | configurable; must not block UI startup |
| `WHISPER_MODEL` | Local model size | small/base trade-off documented |
| `WHISPER_MODEL_DIR` | Model cache | `/models/whisper` in container volume |
| `TTS_PROVIDER` | selected TTS adapter | browser fallback or declared unavailable |
| `XAI_TTS_API_KEY` | Optional server-side TTS secret | empty |
| `GEMINI_API_KEY` / other LLM keys | Optional routing providers | empty; deterministic route still works |
| `SESSION_TTL_SECONDS` | Session expiry | 1800 in demo |
| `RATE_LIMIT_PER_MINUTE` | Request limit | conservative public default |
| `LOG_LEVEL` | Log verbosity | INFO |

Never add `WISPR_API_KEY` to `VITE_*`, `NEXT_PUBLIC_*`, manifest, front-end config, or Docker build args. Use runtime environment/secret mounts.

## 11. Docker and local run requirements

### Docker Compose

- Compose file at repository root: `docker-compose.yml`.
- Service binds `0.0.0.0:8000` in the container.
- Host mapping: `8000:8000`.
- Main service should pass health check through `/healthz`.
- `.env` is optional. Do not fail if the file is absent.
- Provide persistent volume for local STT model cache, not for transient audio.
- Generate required PWA icons during build or commit actual assets; never return a 500 for missing icons.
- Container must serve the actual Bolo Sahayak main screen, not a FastAPI default page.
- Use non-root runtime where practical, pin Python/dependencies, and keep image size reasonable.

Example operational command:

```bash
docker compose up --build
```

Open `http://localhost:8000`. The default demo must work without Wispr, Gemini, xAI, or other credentials. A provider feature may show “key not set” or “provider unavailable,” but the main app must still load.

### Local Python

Support Python 3.11 (matching current Dockerfile and CI intention):

```bash
python -m venv .venv
# Windows PowerShell: .\.venv\Scripts\Activate.ps1
# macOS/Linux: source .venv/bin/activate
python -m pip install -r services/api/requirements.txt
cp .env.example .env  # optional
python run.py
```

The local launcher may bind to `127.0.0.1:8000`; container must bind to `0.0.0.0:8000`.

## 12. Quality gates and verification plan

### 12.1 Static and unit tests

- `python -m compileall -q services packages tools scripts`
- `python -m ruff check .`
- `python -m pytest -q`
- `python tools/validate_registries.py`
- `python tools/build_extension.py` followed by an allow-list determinism check.
- `python tests/eval/run_eval.py --split test`

### 12.2 STT contract tests

Mocked tests must assert:

- Exact POST URL and HTTP method.
- Bearer authorization header.
- JSON content type.
- Base64 WAV payload preserved byte-for-byte.
- Language behavior for explicit locale, automatic detection, and code-mix scenarios.
- Safe `context` dictionary only; no PII/secret values.
- Exact success fields parsed: `text`, `detected_language`, timing metadata where used.
- Missing key, invalid key, HTTP 400/401/403/413/422/429/500, timeout, malformed JSON, empty response, unsupported locale, and oversized recording all map to defined errors.
- Provider failure falls through to local STT or typed path without losing user turn or starting duplicate microphones.

Live integration test (manual / opt-in only):

```bash
WISPR_API_KEY=... python scripts/wispr_live_smoke.py --language bn --fixture tests/fixtures/...
```

Do not create a test script with a fake hardcoded key. Do not check real keys into shell history, docs, or CI variables printed in logs. The script must summarize adapter, detected language, request duration, and success/failure; redact transcript by default.

### 12.3 Dialog and safety tests

- Bengali/Hindi/English/code-mixed user intent routes.
- Bank and scheme resolution only via registries.
- Change-of-mind reroute without session reset.
- Amount pauses and digit pauses cannot submit.
- End word works in each reviewed locale.
- Numeric validation handles commas, Indian grouping, decimals, spoken number words, corrections, and unusual amounts.
- Readback is exact and user must explicitly confirm the current value.
- Final confirmation is invalidated when a field changes.
- OTP/PIN/password/CVV/Aadhaar/card/account identifiers never enter Bolo storage/logs/Wispr context and cannot be auto-filled.
- Private mode and session wipe clear relevant volatile state.
- Production portal action cannot submit or fill; local mock-only behavior is positive-allowlisted.

### 12.4 Browser/E2E tests

Use Playwright in a pinned Python 3.11 environment with browsers installed. Cover:

- Consent, locale selection, microphone permission, capture and STT fallback.
- Main route → question → correction → destination.
- Read-aloud, stop, repeat, barge-in, and no-voice fallback.
- Mock portal form fill, readback, final yes, user-typed OTP, and mock success.
- Official destination opens in guide-only mode; `FILL_MOCK_FIELD` and `SUBMIT_MOCK` are rejected.
- Responsive widths (e.g. 360/390/768/1280 px) and touch target size.
- Keyboard and screen reader contracts; axe-core scan.
- Service worker and icon assets exist and load successfully.

### 12.5 Performance and operations

- Measure end-of-speech → transcript and end-of-speech → next prompt p50/p95 by provider, locale, device class, and network class.
- STT target should be based on real user study; do not optimize only to a synthetic 2.5-second number.
- Add provider concurrency limits, circuit breaker, request budget, and timeout dashboards.
- Monitor error categories/latency counts, not raw utterances.
- Test at least 50 concurrent sessions in the target staging profile if the deployment plan requires it.

### 12.6 GitHub CI

CI must use Python 3.11 and install the pinned browser test dependencies. It should run compile, Ruff, registries, test suite, evaluation, build artifact generation, secret scan, and a Docker image build. Browser tests should not silently skip because fixtures are missing. The release workflow must publish the exact commit that passed CI.

## 13. Current technical gaps to close before release

1. **Wispr truth mismatch:** `DECISIONS.md` and `reports/voice-migration.md` conflict with `stt.py`, `.env.example`, README, and `docs/voice-providers.md`. Reconcile docs with the actual selected adapter path and date the decision.
2. **Live Wispr not verified:** mock HTTP test is not a live provider test. Implement an opt-in smoke test and capture real result only when a key is supplied.
3. **Language ceiling:** browser selectors and prompt validation accept only `en`, `hi`, `bn`; broader STT must not be marketed as complete UI/TTS locale support.
4. **Account-number sensitivity:** `sbi_deposit.json` marks `account_no` false; change to sensitive / tap-only, and block account number in extension fill.
5. **Production fill policy:** ensure positive allowlist of mock origins on every fill path. Current background submission is local-only, but fill restrictions are not sufficiently uniform.
6. **Mock default:** `DEMO_USE_MOCK` currently defaults false in `sites.py`; make demo deployment explicitly mock-first to prevent accidental real site navigation in hackathon demos.
7. **Health semantics:** current health infers Wispr readiness from a non-empty key; distinguish configured from verified/working.
8. **Icons:** icon files were absent from the supplied snapshot and the icon-serving test failed. Generate/ship PWA icons as build artifacts.
9. **Repository export gaps:** supplied text export contains `[Binary file]` placeholders for at least `packages/registries/intents.json`, Bengali prompt pack, and `tools/generate_eval_dataset.py`. Inspect the actual checkout before modifying these files.
10. **Docker proof:** Docker is not installed in the audit environment; Compose startup has not been verified there. Add CI build/start smoke test or verify on a machine with Docker.
11. **Accessibility proof:** axe-core and throttled browser performance checks were recorded as incomplete in project reports. Complete them before pilot.
12. **Session durability:** in-memory sessions are fine for one-process demo only. For a multi-instance public deployment, add a shared store, identity/session ownership, and safe expiry semantics.

## 14. Deployment and release procedure

1. Verify actual Git working tree and current branch; do not overwrite unrelated user changes.
2. Inspect real Wispr docs and compare the implementation with the API contract.
3. Run local tests with no `.env` at all.
4. Start Docker Compose with no `.env`; verify main screen and health endpoint.
5. Run the full browser/E2E suite and registry validation.
6. Add secret scan and confirm no credential leak.
7. Add provider keys through hosting platform secrets only; configure `DEMO_USE_MOCK=true` for demo deployments.
8. Verify Wispr live with an opt-in smoke test and real target-language fixtures.
9. Deploy to staging; run route/form/privacy smoke tests; then promote the same immutable image/commit to production.
10. Confirm public GitHub repository and tested commit if the project is to be reviewed externally.
11. Document rollback version, provider fallback behavior, incident contact, and data-retention settings.

## 15. Official reference

Wispr Flow API documentation: <https://api-docs.wisprflow.ai/llms.txt>  
REST transcription: <https://api-docs.wisprflow.ai/rest_api_transcribe>  
Request schema: <https://api-docs.wisprflow.ai/llms.txt (Request Schema entry)>  
WebSocket API: <https://api-docs.wisprflow.ai/websocket_api>  
Quickstart: <https://api-docs.wisprflow.ai/quickstart>  
Usage & billing: <https://api-docs.wisprflow.ai/llms.txt (Usage & Billing entry)>
