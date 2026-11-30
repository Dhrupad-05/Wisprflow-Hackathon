# Bolo Sahayak — Local Setup, Docker, and Deployment Runbook

**Status:** Deployment handoff template; verify every command on the current target branch before release.  
**Default port:** 8000  
**Default provider behavior:** no API secrets required to start; cloud providers are optional.

---

## 1. Prerequisites

### Local Python run

- Python 3.11 (matches the current Dockerfile/CI target).
- Git.
- A microphone and a browser that supports microphone capture for voice use.
- Internet access on first startup if the local faster-whisper model has to be downloaded. Typed interaction should work before model download completes.

### Docker run

- Docker Engine with Docker Compose v2.
- Port 8000 available on the host.
- Optional persistent volume space for the local speech model cache.

A provider key is not a prerequisite for the app shell, typed routing, mock portals, or health endpoint.

## 2. Local setup — Windows PowerShell

From the repository root:

```powershell
py -3.11 -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install --upgrade pip
python -m pip install -r services/api/requirements.txt
Copy-Item .env.example .env
python run.py
```

Open <http://127.0.0.1:8000>.

If PowerShell blocks activation, use:

```powershell
Set-ExecutionPolicy -Scope Process Bypass
.\.venv\Scripts\Activate.ps1
```

Or call the venv interpreter directly:

```powershell
.\.venv\Scripts\python.exe run.py
```

## 3. Local setup — macOS/Linux

```bash
python3.11 -m venv .venv
source .venv/bin/activate
python -m pip install --upgrade pip
python -m pip install -r services/api/requirements.txt
cp .env.example .env
python run.py
```

Open <http://127.0.0.1:8000>.

`cp .env.example .env` is optional. The app must not require the resulting `.env` file to exist.

## 4. Docker Compose startup

The root `docker-compose.yml` must build from the repository root using `services/api/Dockerfile`, publish port `8000:8000`, and allow the `.env` file to be absent.

Start:

```bash
docker compose up --build
```

Run detached:

```bash
docker compose up --build -d
```

Open <http://localhost:8000>.

Verify:

```bash
curl -fsS http://localhost:8000/healthz
curl -fsS http://localhost:8000/v1/health
curl -fsS http://localhost:8000/ | head
```

The first endpoint must return healthy JSON. The second must report provider configuration/readiness without exposing secrets. The root path must return the Bolo Sahayak HTML screen, not the FastAPI default documentation page.

Stop:

```bash
docker compose down
```

For a local-only speech model cache, mount a named volume at the configured `WHISPER_MODEL_DIR` (for example `/models/whisper`). Do not mount a directory for captured audio; audio must remain transient.

### Compose release checks

- App binds `0.0.0.0:8000` inside the container.
- Host mapping is `8000:8000`.
- `env_file` is optional; no missing `.env` error.
- Add a healthcheck against `/healthz`.
- Build/generate PWA icons so `/icons/icon-192.png` and `/icons/icon-512.png` do not return 500.
- Run as non-root where possible.
- Use a pinned Python base and lock/pin dependencies.
- Persist only model cache/config that is safe to persist. Never persist raw audio or sensitive transcripts.
- Make demo environment explicitly use local mock portals, e.g. `DEMO_USE_MOCK=true`.

## 5. Environment variables

Copy `.env.example` as a template and fill only the values you have been issued. Never commit `.env`.

### Wispr Flow speech-to-text

```dotenv
WISPR_API_KEY=
WISPR_API_URL=https://platform-api.wisprflow.ai/api/v1/dash/api
WISPR_TIMEOUT_SECONDS=20
STT_ORDER=wispr_api,whisper_local,xai_stt,web_speech,text
```

The API key is server-only. The application must work when the variable is empty. To enable live Wispr, the organization must have Flow API access approved by Wispr; use the Developer Platform to create a key. Do not put the key in the frontend, Chrome extension, prompt, screenshot, README, or CI log.

### Optional local speech recognition

```dotenv
WHISPER_MODEL=small
WHISPER_MODEL_DIR=
WHISPER_DEVICE=cpu
WHISPER_COMPUTE_TYPE=int8
WHISPER_ENABLED=1
WHISPER_PRELOAD=1
WHISPER_AUTO_DOWNGRADE=1
```

The local model may download on first start and health may report `loading`. The app screen and typed flow must remain usable while this happens. The model is not a Wispr integration and its language/latency coverage must be represented separately.

### Optional TTS and LLM providers

```dotenv
XAI_TTS_API_KEY=
XAI_TTS_API_URL=https://api.x.ai/v1/tts
XAI_TTS_VOICE=eve
GEMINI_API_KEY=
XAI_LLM_API_KEY=
OPENROUTER_API_KEY=
```

Only set provider variables for credentials you actually own and have permission to use. No LLM key may be required for deterministic demo routing. Wispr does not supply this TTS layer.

### Demo safety

```dotenv
APP_ENV=demo
DEMO_USE_MOCK=true
SESSION_TTL_SECONDS=1800
RATE_LIMIT_PER_MINUTE=100
LOG_LEVEL=INFO
```

Do not enable live portal form automation. A real bank/government website is read-only guidance; automatic fill and submission are local mock-only.

## 6. Run tests and validation

Use a clean Python 3.11 environment with project-pinned dependencies:

```bash
python -m compileall -q services packages tools scripts
python -m ruff check .
python tools/validate_registries.py
python tools/build_extension.py
pytest -q
python tests/eval/run_eval.py --split test
```

For browser E2E, install the pinned Playwright browser and run the browser test suite. Do not consider a run successful if browser fixtures were unavailable or tests silently skipped.

Docker validation:

```bash
docker compose config
docker compose up --build -d
curl -fsS http://localhost:8000/healthz
docker compose logs --tail=200 api
docker compose down
```

For Wispr, run the mocked HTTP tests in every CI build. Live API smoke tests must be opt-in, require a valid runtime key, redact transcripts, and never run by default in forked public CI.

## 7. Deploying a demo/staging instance

1. Use a Docker-capable host and a maintained Linux image.
2. Create a deployment-specific runtime secrets configuration.
3. Set `APP_ENV=demo` or `staging` and `DEMO_USE_MOCK=true`.
4. Configure only the Wispr/LLM/TTS providers the operator has approved.
5. Publish HTTPS at the reverse proxy/load balancer; do not expose a plain HTTP server to public users.
6. Forward the chosen host port to the app container port 8000.
7. Add health checks and restart policy.
8. Set request limits, rate limits, and provider usage budgets.
9. Do not mount persistent raw-audio or transcript directories.
10. Test consent, language, voice capture, local fallback, mock form completion, user-entered OTP, masked logs, and session wipe in staging.
11. Keep official bank/government sites in guide-only mode. Do not enable real-site auto-fill/submit.
12. Record the deployed commit, image digest, environment profile, provider mode, and rollback image.

## 8. GitHub repository and hackathon reviewer checks

Before submitting:

- Repository visibility is Public; verify via GitHub UI or unauthenticated repository URL.
- Root contains `docker-compose.yml` and `.env.example`.
- Compose maps a documented host port (default 8000) to the container and starts with no `.env` file.
- The app responds on the mapped port and displays the Bolo Sahayak main screen.
- No API keys or personal data are committed; scan current files and Git history.
- README has copy/paste commands for local and Docker setup.
- CI has passed for the exact commit being submitted.
- A meaningful implementation diff includes at least 300 lines of original application/test code, not generated code, comments, or template files. Report an actual diff count; do not inflate it.

If repository credentials, ownership permissions, or a Git remote are unavailable, do not claim the repository is public or pushed. Record that gate as NOT VERIFIED.

## 9. Production readiness is a separate gate

A working hackathon container is not production-ready by itself. Before a real public-service pilot, additionally complete:

- Threat model and privacy notice in reviewed local languages.
- User consent, data retention, deletion, and support process.
- Native-speaker prompt and TTS review.
- Device/network testing with target users.
- Security review of all extension and portal automation paths.
- Multi-instance session storage/ownership if the deployment scales beyond one process.
- Provider quotas/budget alarms and service incident procedures.
- Accessibility audit and monitoring for task completion/error rates.
- Partner agreement with the CSC/panchayat and an official-service escalation process.

## 10. Troubleshooting

| Symptom | Likely cause | Action |
|---|---|---|
| Main page does not load in Docker | Container command/root paths/static assets incorrect | Inspect logs; verify app binds `0.0.0.0`; test `/` and icon paths inside container. |
| `docker compose` asks for `.env` | `env_file` is required or compose syntax is incompatible | Make the file optional or remove required `env_file`; defaults must exist in code. |
| Voice shows “key not set” | Wispr key absent | This is expected. Use local STT or typed path; add key only in local/runtime secret config. |
| Wispr responds unauthorized | Key invalid, expired, wrong organization or access not approved | Check Developer Platform and rotate key; do not retry endlessly. |
| Wispr transcript is empty | Silent/too-short audio, unsupported language, incorrect WAV, or provider result empty | Run mic test, check 16kHz PCM16 WAV creation, use verified language code, retry once. |
| Local voice remains loading | Model download/cache access or CPU startup delay | Check logs, model cache volume permissions, `WHISPER_MODEL_DIR`, and `/v1/health`. Typed UI should work in the meantime. |
| Bengali/Hindi read-aloud unavailable | Device has no suitable speech voice and TTS provider is not configured | Report that locale’s TTS as unavailable; offer reviewed alternative/tap flow. Do not silently speak English. |
| Browser microphone blocked | Insecure context or browser permission denied | Use localhost/HTTPS and allow mic permission. |
| Registry validation fails | Invalid JSON, duplicate IDs, missing locale labels, unsafe URL/field setting | Fix registry source; rerun validation and portal consistency tests. |
| Form action rejected | Origin not an explicitly allowed local mock | Expected on official live domains. Use guide-only mode. |

---

## 11. Wispr official documentation

- Documentation index: <https://api-docs.wisprflow.ai/llms.txt>
- Quickstart: <https://api-docs.wisprflow.ai/quickstart>
- REST transcription: <https://api-docs.wisprflow.ai/rest_api_transcribe>
- Request schema and language behavior: follow the Request Schema entry in the current docs index.
- Usage and billing: follow the Usage & Billing entry in the current docs index.
