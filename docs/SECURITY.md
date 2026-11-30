# Security, privacy and user control

## Data-flow inventory

| Flow | Data | Leaves the device? | Stored? |
|---|---|---|---|
| Microphone → `POST /v1/stt` | 16 kHz PCM16 WAV, in memory | Only to the configured STT provider (`wispr_api`, `whisper_local` on the server, `xai_stt`) | No. Never written to disk or logged. |
| Transcript → `POST /v1/turn` | Text the user said | No | Session memory only for the turn; the log stores `"[masked]"` for `heard`. |
| Field answers | Non-sensitive values (name, amount) | No | Session memory (`filled_fields`), cleared by wipe, TTL 1800 s. |
| Account numbers / OTP / PIN / passwords | Never captured | No | Only a `typed_by_you` marker. |
| Page scan (extension) | Field label, type, options, sensitivity | Server (`/v1/page/fields`) | No values, ever. |
| Provider keys | Server env | Server → provider only | No |

## Absolute prohibitions (enforced by tests)

- OTP, PIN, password, CVV, security answer, full Aadhaar, card number and other
  authentication secrets are never captured by voice, put in an LLM prompt or
  Wispr `context`, logged, persisted, auto-filled or spoken aloud.
- Account numbers and identity numbers are sensitive by default. The registry
  marks `account_no.sensitive = true` and `voice_allowed = false`; the dialog
  never parses a sensitive field from speech; the page mapper forces
  financial/identity names to sensitive; the extension and page scanner refuse
  them even when a page claims they are safe.
- No voiceprint and no spoken "yes" is treated as authentication. A spoken yes
  only advances a UI state.

## Live-site boundary

| Surface | Open | Highlight / read | Fill | Submit |
|---|---|---|---|---|
| Local mock portal (`localhost`, `127.0.0.1`) | yes | yes | yes, non-sensitive only | explicit yes only |
| Official allow-listed HTTPS domain | yes (guide) | yes | **never** | **never** |
| Any other origin | no | no | no | no |

Enforcement is layered: `services/api/sites.py` resolves URLs only from
registries and marks live pages `mode: "guide"`; `apps/extension/background.js`
requires `isMockOrigin(tab.url)` before sending `FILL_FIELD` or `SUBMIT` and
rejects `MAIN_FILL` from a non-mock tab; `content.js` checks the same origin
before touching a field and refuses account/identity names.

## Privacy checkpoint

Before the first sensitive field the assistant asks whether anyone is nearby.
"Yes" switches to private mode: prompts stay visible, values stay masked, and
secret entry moves to the user's own typing in the portal. A pause never
advances, confirms or submits.

## HTTP hardening

- Strict same-origin behaviour; no permissive CORS.
- CSP, `X-Content-Type-Options`, `X-Frame-Options: SAMEORIGIN`,
  `Referrer-Policy: no-referrer`, `Permissions-Policy` microphone-only.
- Per-client rate limiting (`RATE_LIMIT_PER_MINUTE`).
- `Cache-Control: no-store` on `/v1/*`.
- Safe 500 responses; provider bodies are reduced to normalized codes.

## Threat model (demo scope)

| Threat | Mitigation |
|---|---|
| Secret pasted into the browser or extension | Keys only in server env; `/v1/health` exposes booleans, not values. |
| Prompt injection in a transcript or page text | Utterances and page labels are data; the router and mapper accept only registry IDs, never URLs or actions. |
| Model invents a portal | URLs come from registries only; an LLM may pick an existing ID. |
| Filling a real bank page | Positive localhost allow-list at API, background and content-script layers. |
| Malicious page widens the extension allow-list | `OPEN_SITE` from a page cannot add origins; registry hosts or the app's own mock origin only. |
| Leaking values in logs/summaries | Redaction, `"[masked]"`, `typed_by_you`, `****` for sensitive read-back. |
| Shared-device disclosure | Consent gate, private mode, masked log, wipe. |

## Retention and incident response

- No persistent store: sessions are in-memory with a TTL; `POST
  /v1/session/{sid}/wipe` deletes immediately.
- On suspected key exposure: rotate in the provider console, update the secret
  store, restart, confirm `/v1/health` shows `configured` (not `ready`) until the
  next successful call.
- Report a safety bug with the state ID, timestamp and masked event log; do not
  include audio or field values.

## Known limitations

- Sessions are per-process; do not run multiple API workers without adding a
  shared session store and ownership checks.
- Browser TTS voices depend on the device; `/v1/locales` reports read-aloud as a
  separate capability and the UI never silently falls back to English.
- The live Wispr round trip is unverified without a key (see
  `docs/WISPR_FLOW_API_REFERENCE.md`).
