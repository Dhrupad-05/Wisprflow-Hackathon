# Bolo Sahayak — Codebase Audit and Implementation Handoff

**Audited snapshot:** `dhrupad-05-wisprflow-hackathon-8a5edab282632443.txt`  
**Snapshot timestamp:** 28 November 2026  
**Format received:** text export with embedded file sections, not a Git repository archive  
**Purpose:** distinguish what already exists from what remains to be implemented and verified.

---

## 1. Executive assessment

Bolo Sahayak is not a blank starter project. The supplied snapshot describes a sizeable, mostly Python/FastAPI and browser-JavaScript application with a multilingual dialog engine, a local STT fallback, a Wispr REST adapter, mock service portals, a registry system, a Chromium extension, and a broad test suite.

The main issue is not simply “Wispr is not connected.” The repository contains a real server-side Wispr adapter and a mocked HTTP contract test. Its live API connection is **not verified** because the project did not have a valid/available `WISPR_API_KEY` for a real round trip. At the same time, project documentation disagrees about whether Wispr is enabled: README/config/provider docs say it is; the decision log and migration report say it was removed.

The app also does not yet meet the user’s full product ambition. The interface, prompt packs, and language allow-list found in this snapshot are centered on English, Hindi, and Bengali. Wispr’s broader transcription language coverage does not automatically provide translated UI copy or spoken read-aloud in each language. There are safety gaps around account numbers and live-site filling that must be fixed before calling this safe for production.

## 2. Repository structure reviewed

The export contains approximately 12,695 lines across the listed project files and 124 extracted file sections. The directory layout is grouped below by concern.

```text
.
├── README.md / DECISIONS.md / PROGRESS.md / DEMO_SCRIPT.md / STUBS.md
├── docker-compose.yml / .env.example / run.py
├── apps/
│   ├── web/                 # Main PWA/static browser UI, audio capture, endpointing UI
│   ├── extension/           # Chrome MV3 side panel, page scanner, floating assistant
│   └── mock-portals/        # Local SBI deposit, KCC, pension, ration, Udyam demo pages
├── services/api/            # FastAPI, state machine, NLU, Wispr STT, TTS, site resolver
├── packages/
│   ├── protocol/            # Message contracts
│   ├── registries/          # Banks, intents, schemes, portal field schemas
│   ├── i18n/                # Locale prompt packs
│   └── voice/               # VAD, endpointing, barge-in utilities
├── docs/                    # Extension and voice-provider docs
├── tests/                   # Unit, integration, browser, security, and STT tests
├── reports/                 # Audit, phase reports, evaluation outputs
├── scripts/                 # STT self-test
├── tools/                   # Registry validation, extension build, icons, eval generation
└── .github/workflows/ci.yml # CI
```

## 3. Existing implementation inventory

### 3.1 Frontend (`apps/web`)

- `index.html`: consent gate, language selectors, assistant layout, primary microphone affordance, typed fallback, portal surface, voice status/diagnostics.
- `app.js`: main stateful UI and API orchestration; around 1,624 lines in the extracted file.
- `audio.js` and `audio-worklet.js`: microphone capture, PCM conversion, resampling and WAV construction.
- `stt-policy.js`: rules for STT fallback behavior.
- `site-open.js`: approved destination handling.
- `styles.css`: responsive interface.
- `manifest.webmanifest` and `sw.js`: installable PWA/service worker assets.

**Current finding:** `index.html` options and `app.js` locale map are explicitly `en`, `hi`, `bn`. TTS tries `/v1/tts`, then browser `SpeechSynthesis`. Indic voice availability depends on the client device. Wispr is not the read-aloud engine.

### 3.2 Backend (`services/api`)

- `main.py`: FastAPI routes, static asset routes, in-memory sessions, health, `/v1/stt`, `/v1/tts`, mock portals, field mapping.
- `dialog.py`: explicit conversation state machine and form flow (around 866 lines in this export).
- `entities.py`: language, bank/scheme, amount, digit and text parsing.
- `router.py`: deterministic intent routing.
- `llm_router.py`: optional provider-neutral structured routing with fallback.
- `stt.py`: normalized provider adapter chain, Wispr STT, local faster-whisper, optional xAI STT and typed/browser fallback.
- `tts.py`: optional xAI text-to-speech proxy.
- `sites.py`: registry-only destination resolution and HTTPS allowed-domain checking.
- `page_map.py`: map public form-field schema to registry labels.
- `security.py`: request/security headers, rate-limiting, safe logging behavior.

### 3.3 Registries and localization

- Banks, schemes, intents, and individual portal definitions reside in `packages/registries`.
- Portal field schemas define labels, types, validation, required state, and sensitivity.
- Prompt packs exist for English, Hindi, and Bengali.
- Current core registry contains bank, scheme and portal records for agriculture credit, PM-KISAN, pensions, ration, Udyam/MSME, account, loan, and SBI-style deposit flows.

**Current finding:** locale selection/validation is not yet extensible to every Wispr-supported STT language. Registry locale labels and prompt packs need a language capability registry and reviewed translations.

### 3.4 Voice pipeline

The intended current browser-to-server path is:

`microphone → AudioWorklet / browser capture → 16 kHz PCM16 WAV → POST /v1/stt → Wispr / fallback adapter → POST /v1/turn → response prompt → POST /v1/tts or browser speech`

The STT order in the extracted code is:

`wispr_api,whisper_local,xai_stt,web_speech,text`

The endpointing package supports longer pauses for amounts and digit strings, slow-speaker mode, end words, and pause-triggered readback. A pause is not meant to submit.

### 3.5 Extension and portal mock system

- MV3 extension has a background service worker, content script, side panel, microphone code, allow-list, and page-scan logic.
- Page scan sends field metadata to the API, not values; field filling/highlighting is relayed back to the tab.
- Local mock portals provide SBI-style deposit, KCC, pension, ration, and Udyam demonstration flows.
- Background logic restricts `SUBMIT` actions to localhost/127.0.0.1.

**Current finding:** the submit restriction is helpful, but fill operations must also be strictly positive-allowlisted to local mock origins. Current content-script heuristic does not reliably catch account numbers, and the mock SBI deposit registry presently marks `account_no` as `sensitive:false`.

### 3.6 Tooling and tests

- Registry validation: `tools/validate_registries.py`.
- Extension allow-list generation: `tools/build_extension.py`.
- PWA icon generation: `tools/make_icons.py`.
- Evaluation: `tests/eval/run_eval.py`, utterance fixtures, reports and confusion matrices.
- CI: `.github/workflows/ci.yml`.
- Test files cover APIs, dialog state, NLU, forms, site opening, voice pipeline, endpointing, security, extension, and browser workflows.

## 4. Wispr adapter: exact current state

### Present in code

`services/api/stt.py` contains `WisprSttAdapter` with:

- `WISPR_API_KEY` read from server environment.
- `WISPR_API_URL` defaulting to `https://platform-api.wisprflow.ai/api/v1/dash/api`.
- `WISPR_TIMEOUT_SECONDS` defaulting to 20.
- Bearer authorization.
- Base64 WAV audio.
- Optional language list.
- `context.app`, `context.dictionary_context`, and empty `textbox_contents`.
- Response parse of `text` and `detected_language`.
- Normalized timeout, HTTP, authentication, oversized, and unsupported-language errors.

`build_adapters()` includes `wispr_api`. `DEFAULT_ORDER` puts Wispr first. `transcribe()` loops through adapters and falls through on normalized error or empty transcription.

### Present in tests

The extracted `tests/test_whisper_local.py` contains a mocked `test_wispr_matches_documented_response_and_request`. It asserts the expected default endpoint, bearer header, language array, dictionary context, and example response shape.

### Not proven

- No verified successful live request to Wispr using a currently valid API key.
- No live Bengali/Hindi/code-mixed audio quality test against the actual developer account.
- No evidence that every language advertised by the provider has been validated in this app.
- No browser/client streaming WebSocket implementation.

### Documentation conflict

| File | Claim | Status |
|---|---|---|
| `README.md` | Wispr is primary cloud STT; local Whisper is fallback | Consistent with current adapter code |
| `.env.example` | `WISPR_API_KEY`, API URL and timeout exist; Wispr first in `STT_ORDER` | Consistent with current adapter code |
| `docs/voice-providers.md` | Wispr REST is tried first when key exists | Consistent with current adapter code |
| `DECISIONS.md` | Wispr intake was removed; xAI STT/TTS became pipeline | Conflicts with current adapter code |
| `reports/voice-migration.md` | Wispr adapters/environment intake removed | Conflicts with current adapter code |
| `PROGRESS.md` | Wispr mocked contract implemented; live round-trip not verified without key | Consistent with actual test/live status |

**Required action:** compare the actual Git history/current branch, identify the intended provider order, update the stale decision/migration records, and preserve the real implementation. Do not remove a working adapter based only on stale migration prose.

## 5. Critical product and security gaps

### P0 — Must fix before any external demo with data

1. **Account number not sensitive in mock registry:** current `packages/registries/portals/sbi_deposit.json` declares `account_no.sensitive=false`. Change to sensitive/tap-only and ensure masking/logging/extension guards obey it.
2. **Production page fill policy:** extension must reject every field-fill action unless origin is an explicit local mock origin. Approved official domains are for guide-only navigation, not automation.
3. **Sensitive speech capture:** actively warn users not to speak account numbers, Aadhaar, OTP, PIN, passwords, CVV or card data. Do not send these in Wispr `context` or LLM prompts. Prefer direct typing/tapping in the user’s trusted destination.
4. **Demo navigation default:** `sites.py` currently reads `DEMO_USE_MOCK` with a default of false. Set the demo profile to mock-only and prevent accidental live transaction-like workflows.
5. **Health semantics:** `/v1/health` treats a non-empty Wispr key as enabled/ready. Show configured vs reachable/last successful separately; a key string is not a health test.

### P1 — Required for target product completeness

6. Expand locale registry beyond en/hi/bn, while separating STT, translation/UI pack, and TTS capability.
7. Ensure read-aloud covers form help, values, readback, error state, and final summary; include voice capability detection per locale.
8. Strengthen amount parsing and slow-speaker behavior with real target-speaker data, not only synthetic audio.
9. Validate portal fingerprint/field schema; unknown fields must default to sensitive/read-only.
10. Implement session ownership and a durable store only if deploying more than one API process; the current session dictionary is demo-only.
11. Add route/field analytics that contain counts and masked state metadata only.

### P2 — Reliability/release work

12. Fix icon build/serving; current supplied export lacks the two PWA PNG icons.
13. Complete axe-core accessibility and throttled browser performance verification.
14. Make Playwright browser fixtures part of the pinned CI environment; no silent test skips.
15. Add Docker compose health check, persistent model cache volume, and clean no-key smoke test.
16. Add exact public GitHub and release verification after a remote is supplied.

## 6. Reproduced validation in this audit environment

The uploaded text snapshot was reconstructed into a temporary directory for inspection. It is not equivalent to cloning the original Git repository: some file contents are explicitly represented by `[Binary file]` placeholders and some assets are absent.

Results recorded against that reconstructed export:

| Check | Result | Interpretation |
|---|---|---|
| `pytest -q` | 255 passed, 30 errors, 1 failed | Most backend/unit tests passed. Browser test errors were caused by Playwright fixtures/browser plugin unavailable in this runtime. The one failure was a missing PWA icon asset returning 500. |
| `python tests/eval/run_eval.py --split test` | 91.964% exact accuracy, 112 rows | Existing evaluator runs. MSMS domain score and Bengali language score are weaker than other reported classes; continue targeted evaluation. |
| `python tools/validate_registries.py` | Failed | Extracted `packages/registries/intents.json` was replaced with `[Binary file]` in the text export, so the reconstructed JSON could not be validated. Inspect the real checkout. |
| `python -m compileall -q services packages tools scripts` | Failed for `tools/generate_eval_dataset.py` | That extracted file was also represented as `[Binary file]`; no conclusion about original source validity. |
| `python -m ruff check .` | Not run successfully | Ruff was not installed in the active audit runtime. Project CI should install pinned dependencies and run it. |
| `python tools/build_extension.py` | Passed | Extension allow-list generator ran on the extracted registries. |
| Docker / Compose | Not verified | Docker executable was absent from this audit environment. |
| Live Wispr | Not verified | No usable `WISPR_API_KEY` was available. |
| Full live accessibility scan | Not verified | Project report itself notes axe-core gate incomplete. |

The project’s own `PROGRESS.md` reports historical gate snapshots including a 206-pass pytest run and 91.96% evaluation. Treat those as project-reported historical evidence, not as a reproduction of this current audit environment.

## 7. Repository delivery constraints

The user-provided artifact is a text export, not a Git remote or clone. The audit environment did not include a configured Docker executable or a GitHub repository target. Therefore this audit cannot truthfully certify:

- that the GitHub repository is public;
- that any commit has been pushed;
- that Docker startup works on the reviewer’s machine;
- that live Wispr audio calls succeeded;
- or that the original repository’s binary/export-placeholder files match the extracted reconstruction.

The implementation prompt therefore instructs a code editor agent to work against the actual repository checkout, preserve uncommitted changes, run all tests in a clean Python 3.11 environment, validate Docker on a Docker-enabled machine/CI, verify the public remote, and report any unavailable gate transparently.

## 8. Recommended implementation order

1. Inspect actual checkout, Git status, branch, remote, and all project docs; compare this audit with real source files.
2. Re-open Wispr official docs; reconcile the contradictory migration/decision files.
3. Fix safety P0 issues: account number sensitivity, live-origin fill rejection, mock-first setting, health semantics.
4. Validate no-key startup and Docker Compose; fix icons/build asset generation.
5. Add explicit live Wispr smoke script (opt-in) and error-path tests.
6. Build extensible language registry, then separate STT locale support from reviewed UI translations and TTS.
7. Complete E2E/accessibility/performance and CI checks.
8. Update README, deployment runbook, API setup docs, progress report, and release evidence.
9. Verify public GitHub state and push only with permission/credentials; do not claim a push if not completed.

---

## 9. Current state after the 2026-11-28 hardening pass

This audit was written against a text export. The current Git checkout was
re-inspected and the findings were resolved as follows. Commands and results are
in `reports/release-evidence.md`.

| Audit item | Resolution |
|---|---|
| P0-1 `account_no` marked non-sensitive | Fixed. `packages/registries/portals/sbi_deposit.json` now has `sensitive: true` and `voice_allowed: false`. `dialog.py` never parses a sensitive field from speech; it stores only a `typed_by_you` marker. `page_map.py` and the extension force account/Aadhaar/PAN/card/UPI/phone names to sensitive. |
| P0-2 production page fill policy | Fixed. Fill and submit are positive-allowlisted to `localhost`/`127.0.0.1` in `sites.py`, `background.js` (including `MAIN_FILL`) and `content.js`. A page can no longer widen the extension allow-list via `OPEN_SITE`. |
| P0-3 sensitive speech capture | Fixed. Account numbers are refused by voice, sensitive values are never stored or read back, and `.env.example`/consent copy tell users to type secrets in the portal. |
| P0-4 demo navigation default | Fixed. `site_mode()` defaults to `mock`; live navigation needs `DEMO_USE_MOCK=false` and `ALLOW_LIVE_SITES=true` and stays `mode: "guide"`. |
| P0-5 health semantics | Fixed. `stt_providers`/`tts_providers` report `configured`/`ready`/`loading`/`unavailable` plus `last_success`; the UI only names an engine after a real success. |
| P1-6 locale registry | Fixed. `packages/registries/locales.json` + `services/api/locales.py` + `GET /v1/locales` separate STT, reviewed UI and read-aloud; 10 STT-only codes are exposed as not selectable. |
| P1-9 unknown fields fail closed | Fixed in `page_map.py` via forced sensitivity plus label-only mapping; no values are accepted. |
| P2-12 icons | Confirmed present and served; `tests/test_phase4_upgrades.py` checks both PNGs. |
| P2-13 axe / throttled CDP | Still NOT RUN; documented as a residual limitation. |
| P2-15 compose healthcheck / cache volume | Added to `docker-compose.yml` and the Dockerfile; startup itself is NOT RUN locally (no Docker). |
| Doc conflict (Wispr removed vs present) | `DECISIONS.md` and `reports/voice-migration.md` now carry dated superseding notes; the live contract is recorded in `docs/WISPR_FLOW_API_REFERENCE.md`. |

Live Wispr remains unverified without `WISPR_API_KEY`; the repository is public
(`"private": false` via the GitHub API on 2026-11-28), but this pass was not
committed or pushed.
