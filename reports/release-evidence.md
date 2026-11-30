# Release evidence — 2026-11-28

Environment: Windows 11, Python 3.13 virtualenv at `.venv`, branch
`feature/Linkopen1`, commit base `33eb483` plus the uncommitted changes listed
below. No provider key was available. Docker is not installed on this machine.

Pre-existing uncommitted work from the previous voice/site phase was preserved;
this pass builds on top of it.

## Gate results

| Gate | Command | Result | Evidence |
|---|---|---|---|
| Byte-compile | `python -m compileall -q services packages tools scripts` | **PASS** | exit 0 |
| Lint | `python -m ruff check .` | **PASS** | `All checks passed!` |
| Registry validation | `python tools/validate_registries.py` | **PASS** | `Registry validation passed: 9 portals, 13 banks, 4 schemes, 13 locales.` |
| Extension allow-list build | `python tools/build_extension.py` | **PASS** | `Generated ...allowlist.js: 18 allowed hosts` |
| Test suite | `python -m pytest -q` | **PASS** | `322 passed, 3 warnings` (was 286 before this pass) |
| Intent evaluation | `python tests/eval/run_eval.py --split test` | **PASS** | exact accuracy `0.9196428571428571`, named-entity accuracy `1.0` (9 rows) |
| Keyless startup | `python run.py` with every provider key empty | **PASS** | `/healthz` → `{"status":"ok","demo_mode":true}`; `/` serves the app; typed Hindi turn reached `FORM_FILLING` + `OPEN_PORTAL` |
| Health semantics | `GET /v1/health` | **PASS** | providers report `configured`/`ready`/`unavailable` + `last_success`; `site_mode: "mock"`; no key values |
| Locale matrices | `GET /v1/locales`, `/i18n/ta.json` | **PASS** | `ui = [en,hi,bn]`, `ta` in `stt` only, `/i18n/ta.json` → 404 |
| Mock-only fill/submit | `tests/test_phase6.py`, `tests/test_release_gates.py` | **PASS** | official domains guide-only; account/OTP refused even when claimed non-sensitive |
| Account sensitivity | `tests/test_phase2.py`, `tests/test_phase4*.py` | **PASS** | spoken account digits are refused; only `typed_by_you` is stored; summary masks |
| Wispr REST contract | `pytest tests/test_wispr_contract.py` | **PASS** | 18 mocked cases: schema, auth, language array, 400/401/403/413/422/429/500, timeout, transport, malformed, empty, missing key |
| Docker Compose config/start | `docker compose config`, `docker compose up --build -d` | **NOT RUN** | Docker is not installed (`docker: command not found`). CI has a docker job. |
| Live Wispr round trip | `python scripts/wispr_smoke.py` | **NOT RUN** | `WISPR_API_KEY` absent. Script is opt-in and prints no key/transcript. |
| Public GitHub repository | `GET https://api.github.com/repos/Dhrupad-05/Wisprflow-Hackathon` | **PASS** | `"private": false` (verified 2026-11-28) |
| Push of the tested commit | `git push` | **NOT RUN** | No push was authorized; changes remain local and uncommitted. |
| axe-core / throttled CDP | — | **NOT RUN** | Tooling not installed; existing markup/touch-target contracts pass. |
| Real human Hindi/Bengali microphone test | — | **NOT RUN** | Requires a human speaker and a real microphone. |

## Meaningful change volume

Tracked diff: **832 insertions, 183 deletions across 38 files**, plus new
files not yet tracked (`tests/test_release_gates.py`, `tests/test_wispr_contract.py`,
`services/api/locales.py`, `packages/registries/locales.json`,
`docs/DEPLOYMENT.md`, `docs/SECURITY.md`, `docs/DEPLOYMENT_AND_LOCAL_SETUP.md`,
`docs/CODEBASE_AUDIT.md`, `docs/WISPR_FLOW_API_REFERENCE.md`, `PRD.md`, `TRD.md`,
`IMPLEMENTATION_PROMPT.md`, `.dockerignore`). Application and test code accounts
for well over the ~300 hand-authored lines required.

## Requirement → implementation

| Requirement | Implementation | Verification |
|---|---|---|
| Account/identity data is sensitive and tap-only | `sbi_deposit.json` (`sensitive: true`, `voice_allowed: false`), `dialog._fill_field/_mark_typed`, `page_map.FINANCIAL_IDENTITY`, `content.js`/`page-scan.js` | phase 2/4 tests, release gates, extension test |
| Official domains guide-only; fill/submit mock-only | `sites._site`, `background.isMockOrigin`, `content.mockOrigin`, `MAIN_FILL` guard | phase 6, release gates |
| Mock-first demo | `sites.site_mode()` (`DEMO_USE_MOCK` default true, `ALLOW_LIVE_SITES` second opt-in) | `test_open_site.py`, release gates |
| Truthful health | `_provider_state`, `stt_providers`, `tts_providers`, `last_success`, `stt-policy.js` | phase 1 voice, release gates |
| Locale capability truth | `packages/registries/locales.json`, `services/api/locales.py`, `GET /v1/locales` | release gates |
| Registry integrity | `tools/validate_registries.py` (URLs, allow-lists, mock pages, sensitivity, prompt packs, locales) | validator gate |
| Wispr contract + errors | `services/api/stt.py`, `tests/test_wispr_contract.py`, `scripts/wispr_smoke.py`, `docs/WISPR_FLOW_API_REFERENCE.md` | 18 mocked tests; live NOT RUN |
| No-key startup, Docker, docs | `docker-compose.yml`, `Dockerfile`, `.env.example`, `docs/DEPLOYMENT.md`, `README.md` | keyless live check PASS; Docker NOT RUN |
| Documentation set | `PRD.md`, `TRD.md`, `IMPLEMENTATION_PROMPT.md`, `docs/{WISPR_FLOW_API_REFERENCE,CODEBASE_AUDIT,SECURITY,DEPLOYMENT,DEPLOYMENT_AND_LOCAL_SETUP}.md` | present |
| Contradictions reconciled | `DECISIONS.md`, `PROGRESS.md`, `reports/voice-migration.md` dated superseding notes | preserved history, explicit replacement |

## Residual limitations

1. Docker is unverified locally; `docker compose config/up` must be run on a
   Docker-enabled machine (CI job provided).
2. No live Wispr call: the key is absent. Mocked contract coverage is complete.
3. The test suite uses Playwright's Chromium; real-device Android performance,
   axe-core and throttled-CDP scans were not run.
4. Sessions are in-memory and single-process; multi-worker deployment needs a
   shared store and ownership checks.
5. Browser read-aloud depends on installed device voices; the app reports
   read-aloud availability per locale rather than substituting English.
6. Changes are uncommitted and unpushed; the public-repository requirement is
   verified for the existing remote, not for this diff.
