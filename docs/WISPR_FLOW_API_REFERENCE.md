# Wispr Flow API — Integration Reference for Bolo Sahayak

**Checked:** 28 November 2026  
**Source of truth:** Official Wispr Flow API documentation, linked below.  
**Purpose:** Give the coding agent a reliable integration contract. Before changing code, it must reopen the official documentation and reconcile this snapshot with the latest published contract.

---

## 0. Verification record (implementation check)

**Re-checked live:** 2026-11-28 against
<https://api-docs.wisprflow.ai/llms.txt>,
<https://api-docs.wisprflow.ai/rest_api_transcribe> and
<https://api-docs.wisprflow.ai/request_schema>.

Confirmed against the live pages and implemented in `services/api/stt.py`:

| Item | Live documentation | Code |
|---|---|---|
| Endpoint | `POST https://platform-api.wisprflow.ai/api/v1/dash/api` | `WISPR_API_URL` default matches |
| Auth | `Authorization: Bearer <API key>` | Bearer header |
| Body | `audio` (base64 16 kHz WAV, required), `language` (ISO 639-1 array), `context` (object) | same keys, no `properties` |
| Language semantics | size 1 forces the language; omitted = autodetect (less accurate) | one code sends `[code]`, none sends `[]` |
| Success | `{id, text, detected_language, total_time, generated_tokens}` | `text` and `detected_language` parsed |
| Limits | 25 MB or 6 minutes | client rejects > 25 MB before the call |
| Errors | 400, 401, 413, 500 documented | normalized; 422/429 also handled |

Discrepancies preserved rather than silently "fixed":

1. The OpenAPI block lists `required: [audio, properties]` and a string
   `properties.language`, while the prose and Request Schema page make `audio`
   the only required field and use an optional `language` **array** plus
   `context`. The adapter follows the prose/schema and never sends `properties`.
2. `403`, `422` and `429` are not in the published response list but occur in
   practice; they are mapped to `unauthorized`, `unsupported_language` and
   `rate_limited` without exposing the upstream body.
3. The docs advertise 100+ languages but publish no exhaustive list. The app
   therefore tracks a *verified* subset in `packages/registries/locales.json`
   and never claims a language is fully supported from recognition alone.

Live round trip status: **NOT RUN** in this environment. `WISPR_API_KEY` is not
set. The opt-in command is `python scripts/wispr_smoke.py`; it prints only the
HTTP outcome, the transcript length and the detected language.

---

## 1. What the API does

Wispr Flow’s Voice Interface API converts audio to text and returns edited/cleaned transcription. Official overview documentation advertises 100+ languages and describes two transports:

- **REST:** one audio payload per request; simplest option for Bolo’s current stop-recording → transcribe flow.
- **WebSocket:** streaming audio packets and partial/final transcription; evaluate only if measured latency requires it.

Wispr’s transcription API is STT, not TTS. Bolo must use a separate text-to-speech provider or a tested device/browser voice to read prompts and form fields aloud.

Official docs:

- Documentation index: <https://api-docs.wisprflow.ai/llms.txt>
- Introduction: <https://api-docs.wisprflow.ai/>
- Quickstart: <https://api-docs.wisprflow.ai/quickstart>
- REST transcription: <https://api-docs.wisprflow.ai/rest_api_transcribe>
- Request schema: <https://api-docs.wisprflow.ai/llms.txt (Request Schema entry)>
- WebSocket API: <https://api-docs.wisprflow.ai/websocket_api>
- Usage and billing: <https://api-docs.wisprflow.ai/llms.txt (Usage & Billing entry)>
- REST with client auth: <https://api-docs.wisprflow.ai/rest_api_transcribe_client_auth>
- Client-side auth basics: <https://api-docs.wisprflow.ai/client-side-auth-basics>
- Generate access token: <https://api-docs.wisprflow.ai/generate_access_token>
- Warm-up: <https://api-docs.wisprflow.ai/warm_up_api>

## 2. Account and API-key requirements

- Wispr API access is an approved/limited developer-platform capability. The quickstart instructs developers to create an API key in the Developer Platform; if the organization lacks access, request access from Wispr through the contact route documented by the provider.
- The organization API key is a server-side secret. In Bolo Sahayak, keep it in runtime environment configuration such as `.env` locally or a hosting provider’s secret manager.
- Never place the org key in client JavaScript, HTML, PWA config, extension source, local browser storage, request URLs visible to the client, or Git history.
- Keep `.env.example` empty/placeholder-only. The app must start when `WISPR_API_KEY` is absent.

Environment variables used by this repository:

```dotenv
WISPR_API_KEY=
WISPR_API_URL=https://platform-api.wisprflow.ai/api/v1/dash/api
WISPR_TIMEOUT_SECONDS=20
STT_ORDER=wispr_api,whisper_local,xai_stt,web_speech,text
```

The code currently implements these variables in `services/api/stt.py` and `.env.example`. A non-empty key is configuration evidence, not proof that the key is valid or the API is reachable.

## 3. REST transcription — recommended Bolo MVP integration

### Endpoint

```http
POST https://platform-api.wisprflow.ai/api/v1/dash/api
Authorization: Bearer <WISPR_API_KEY>
Content-Type: application/json
```

### Audio input contract

`audio` is required. It must be base64-encoded WAV audio at 16 kHz. The quickstart specifically instructs clients to convert browser-recorded WebM/Opus or other capture formats to 16 kHz WAV before sending.

Documented maximum size/duration: 25 MB or 6 minutes. Bolo should use a much smaller practical per-utterance cap to reduce latency and cost, while rejecting invalid/oversized clips before calling Wispr.

Recommended capture format:

- Mono audio.
- 16,000 Hz sample rate.
- PCM 16-bit WAV.
- WAV container header included before base64 encoding.
- Audio decoded and validated in memory only; do not persist by default.

### Request body example

```json
{
  "audio": "<base64-encoded-16khz-wav>",
  "language": ["bn"],
  "context": {
    "app": {
      "type": "other"
    },
    "dictionary_context": [
      "Kisan Credit Card",
      "PM-KISAN",
      "SBI"
    ],
    "textbox_contents": {
      "before_text": "",
      "selected_text": "",
      "after_text": ""
    }
  }
}
```

### Request fields

| Field | Required? | Type | Meaning / Bolo use |
|---|---|---|---|
| `audio` | Yes | string | Base64-encoded 16 kHz WAV audio. Validate before sending. |
| `language` | No | string array | ISO 639-1 language code(s). If a single code is provided, transcription is constrained to that language. If omitted, Wispr can autodetect across its language set; docs note this can be less accurate. |
| `context` | No | object | Optional contextual hints to improve transcription. Keep minimal and non-sensitive. |
| `context.app` | No | object | `type` can be `email`, `ai`, or `other`; `name` may identify app. Bolo should use `other` or an accurate product value if supported. |
| `context.dictionary_context` | No | string array | Uncommon terms, proper nouns, product/scheme/bank names. Do not include account numbers, personal identity numbers, OTPs, PINs, or passwords. |
| `context.user_identifier` | No | string | Optional provider context. Do not send user ID unless there is a documented product need and privacy review. |
| `context.user_first_name` / `user_last_name` | No | string | Optional. Omit by default; not needed for scheme routing. |
| `context.textbox_contents` | No | object | `before_text`, `selected_text`, and `after_text`; omit or send empty strings for this application. |
| `context.conversation` | No | object | Optional conversation ID/participants/messages. Do not send full user conversation by default. |
| `context.screenshot`, `content_text`, `content_html` | No | optional contextual content | Not needed for the Bolo voice flow; omit. |
| `properties` | Deprecated | object | Legacy context shape. If `context` is supplied, `properties` is ignored. Prefer `context`. |

### Response on success

HTTP 200 response:

```json
{
  "id": "550e8400-e29b-41d4-a716-446655440000",
  "text": "SBI mein paanch hazaar jama karna hai",
  "detected_language": "hi",
  "total_time": 432,
  "generated_tokens": 9
}
```

The example is illustrative; the ID and values are not guaranteed. Required application behavior:

- Use `text` as the transcript input for Bolo’s dialog layer.
- Preserve `detected_language` when present and map it into the app’s locale registry.
- Capture `total_time`/request latency as metadata if useful.
- Do not log raw audio or raw transcript by default.
- Never treat the transcript itself as confirmation for a sensitive or high-impact operation.

### REST integration pseudo-code

```python
async def wispr_transcribe(audio_b64: str, language: str | None, dictionary: list[str]):
    payload = {
        "audio": audio_b64,
        "context": {
            "app": {"type": "other"},
            "dictionary_context": dictionary,
            "textbox_contents": {
                "before_text": "",
                "selected_text": "",
                "after_text": "",
            },
        },
    }
    if language:
        payload["language"] = [language]

    async with httpx.AsyncClient(timeout=20) as client:
        response = await client.post(
            "https://platform-api.wisprflow.ai/api/v1/dash/api",
            headers={"Authorization": f"Bearer {WISPR_API_KEY}"},
            json=payload,
        )
        response.raise_for_status()
        body = response.json()
        text = str(body.get("text") or "").strip()
        if not text:
            raise EmptyTranscript()
        return {
            "text": text,
            "detected_language": body.get("detected_language"),
            "provider_id": body.get("id"),
            "provider_latency_ms": body.get("total_time"),
        }
```

This is contract-level pseudocode; use the implementation already in `services/api/stt.py` where correct rather than duplicating a second client.

## 4. Language handling and code-mixing

The request schema specifies ISO 639-1 codes. A single language hint constrains the transcript; omitting `language` enables auto-detection across Wispr’s supported languages, which the documentation says may be less accurate.

Important limits:

- The docs overview advertises 100+ languages.
- The REST request schema itself does not enumerate a definitive complete list of every currently supported language code.
- The provider language support can change; re-check current docs/account access before shipping a language selector.
- Hindi, Hinglish, and other language capabilities mentioned in Flow product pages should not be treated as proof that every code-mixed dialect is equally accurate in every API path.
- “Wispr transcribes this language” does not mean Bolo has localized UI text or TTS voices for it.

Bolo implementation rule:

1. Maintain a `wispr_stt_languages` registry sourced from the latest official list or provider confirmation.
2. Record per-language status and verification date.
3. For an explicitly selected locale, send one locale code when that is the right behavior.
4. For code-mix, test automatic detection first; if the official API documents multi-language candidate semantics for the current version, evaluate a candidate list. Do not assume undocumented array behavior.
5. Keep a separate translation-pack and TTS-voice status for each locale.
6. If STT works but TTS/translation does not, label the locale “transcription available; read-aloud partially supported,” not “fully supported.”

## 5. Error handling requirements

The official docs and provider behavior can return authentication, malformed request, invalid audio, unsupported language, quota/rate, and server errors. Normalize them into application-level error codes; do not echo upstream error bodies to end users.

| Upstream condition | Bolo normalized code | User action |
|---|---|---|
| `WISPR_API_KEY` missing | `missing_key` | Use configured local STT or typed input; show “cloud speech key not set” only in diagnostics. |
| HTTP 401/403 or auth message | `unauthorized` | Do not retry; skip to fallback; operator must rotate/check key. |
| HTTP 400 malformed payload/audio | `invalid_audio` or `bad_request` | Show mic retry guidance; record safe diagnostic. |
| HTTP 413 / documented size exceeded | `too_large` | Ask user to speak a shorter turn; split only at safe utterance boundaries. |
| Unsupported locale / HTTP 422 or matching error | `unsupported_language` | Offer a verified locale fallback or typed input; do not silently change language. |
| HTTP 429 | `rate_limited` | Bounded backoff or local fallback; apply app-level quotas. |
| Timeout/network/5xx | `timeout` / `provider_unavailable` | Local STT fallback or clear retry. |
| HTTP success but malformed JSON | `malformed_response` | Fallback; log only response status and schema error. |
| HTTP success but empty text | `empty` | Ask user to try again; do not auto-submit or launch a second microphone session. |

Do not retry indefinitely. Never retry a billed audio POST after an ambiguous network timeout unless the provider documents idempotency or the user intentionally repeats the utterance.

## 6. Warm-up API

The docs also publish a warm-up endpoint for reducing cold-start latency:

```http
GET https://platform-api.wisprflow.ai/api/v1/dash/warmup_dash
Authorization: Bearer <WISPR_API_KEY>
```

Illustrative response:

```json
{"status": "warmed"}
```

Use this optionally at application start or before an anticipated voice session, with a bounded timeout and without blocking the main screen. Do not use it as proof of valid language quality or as a substitute for a real transcription smoke test.

## 7. WebSocket API — optional future streaming mode

Official key-auth endpoint example:

```text
wss://platform-api.wisprflow.ai/api/v1/dash/ws?api_key=Bearer%20<YOUR_API_KEY>
```

The docs also describe a client-auth endpoint:

```text
wss://platform-api.wisprflow.ai/api/v1/dash/client_ws?client_key=Bearer%20<CLIENT_KEY>
```

WebSocket flow, as documented:

1. Establish the authorized WebSocket connection.
2. Send the start/authentication configuration message required by the current WebSocket schema.
3. Stream audio packets sequentially. Packet metadata includes `packets`, `volumes`, `packet_duration`, `audio_encoding: "wav"`, and `byte_encoding: "base64"`.
4. Keep packet durations consistent; examples recommend roughly one-second chunks.
5. Commit the recording with `total_packets`.
6. Handle partial text updates and final transcription messages, including `status: "text"`, `body.text`, and `body.detected_language`.
7. Handle provider errors (`status: "error"`) and close/release audio resources safely.

Do not infer an undocumented chunk protocol from an old snippet. Re-open the current API reference and exact WebSocket quickstart before implementing. Do not expose the long-lived organization API key in a client URL. For browser streaming, use the documented client-auth flow and short-lived token only after validating the security model.

## 8. Client authentication (future only)

The docs describe an organization API key used to generate a client token:

```http
POST https://platform-api.wisprflow.ai/api/v1/dash/generate_access_token
Authorization: Bearer <ORG_API_KEY>
Content-Type: application/json
```

Illustrative request:

```json
{
  "client_id": "anonymous-session-or-device-id",
  "duration_secs": 600,
  "metadata": {}
}
```

The response includes an `access_token` JWT and `expires_in`. Client REST uses `POST /client_api` with `Authorization: Bearer <JWT>`; client WebSocket uses the client WebSocket endpoint documented above. The client token must be short-lived, scoped to the minimum appropriate client identity, revocable, and never interchangeable with the organization key.

Do not implement direct browser-to-Wispr calls for the MVP unless a reviewed architecture specifically needs them. Existing server-side `/v1/stt` is safer and matches the app’s current capture flow.

## 9. Billing and usage controls

The official usage documentation describes usage-based billing, with near-real-time usage visibility in the Developer Platform and billing terms depending on the organization contract. Do not assume the provider dashboard enforces an application-specific spend cap.

Bolo must implement its own:

- Per-session/per-user request limits.
- Audio duration and size caps.
- Provider timeout and concurrency bounds.
- Optional daily/monthly usage budget and circuit breaker.
- Cost/usage event counters without raw audio or transcript.
- Admin diagnostics for configured provider, last successful call time, latency, and normalized error counts.

## 10. Current repository integration audit

The provided source snapshot includes:

- `services/api/stt.py`: `WisprSttAdapter`, default URL, bearer auth, base64 WAV payload, language array, dictionary context, response parsing, timeout/error normalization.
- `.env.example`: `WISPR_API_KEY`, `WISPR_API_URL`, `WISPR_TIMEOUT_SECONDS`, and `STT_ORDER` with Wispr first.
- `tests/test_whisper_local.py`: mocked REST contract test that checks URL, Authorization, language, dictionary context, and response text.
- `docs/voice-providers.md` and `README.md`: describe Wispr as primary cloud STT path.

The source snapshot also includes stale/conflicting records:

- `DECISIONS.md` says Wispr intake was removed and xAI became primary.
- `reports/voice-migration.md` says the Wispr adapter/environment variables were removed.

These conflict with the current adapter code and current environment template. Reconcile them with the actual code and commit history. The repo reports no live Wispr round-trip because a valid `WISPR_API_KEY` was not present.

**Conclusion:** the server-side REST adapter exists and has mocked contract coverage; live credentials, provider entitlement, and end-to-end real audio success remain to be verified. Do not describe a mocked test as a live connection.

## 11. Documentation change protocol for coding agents

Before editing Wispr code:

1. Open `https://api-docs.wisprflow.ai/llms.txt`.
2. Open the current Quickstart, REST transcription, request schema, Usage & Billing, and any relevant auth/streaming page.
3. Compare endpoint, auth, audio format, payload fields, and response fields with `services/api/stt.py`.
4. Record the checked date and differences in this file or `docs/voice-providers.md`.
5. Make changes only where a discrepancy or missing resilience feature exists.
6. Preserve mocked contract tests and add negative/error-path tests.
7. Perform a live smoke test only with a valid key supplied through environment secrets and explicit user/operator opt-in.

## 12. Official-source-derived facts versus design choices

**From official Wispr documentation:** REST endpoint and bearer auth; base64 16 kHz WAV; 25 MB / six-minute limits; optional ISO 639-1 language array; context schema; success response fields; WebSocket streaming; client token option; warm-up endpoint; usage-based billing; overview claim of 100+ languages.

**Bolo design choices:** REST first; keep organization key server-side; minimal dictionary context; no PII in context; fallback chain; per-user quotas; app-specific audio limits; separate TTS and translation providers; mock-only form submission.
