# Deployment

One FastAPI process serves the web app, the API, i18n packs and the local mock
portals on a single port. The documented port is **8000**.

## Docker (primary reproducible target)

```bash
docker compose up --build          # no .env, no keys required
docker compose ps                  # api should become healthy
curl -fsS http://localhost:8000/healthz
curl -fsS http://localhost:8000/v1/health
curl -fsS http://localhost:8000/ | head
```

- `docker-compose.yml` maps `8000:8000`, declares a `healthcheck` on
  `/healthz`, keeps `.env` optional (`required: false`) and mounts the
  `whisper-cache` volume at `/app/.cache/whisper` so the local model is
  downloaded once.
- `services/api/Dockerfile` binds `0.0.0.0:8000` inside the container and ships
  its own `HEALTHCHECK`.
- The image serves the real Bolo Sahayak screen with no provider key. Voice
  shows `DEMO MODE`/`voice loading`; typed input and the mock portals work.

## Native (Windows / macOS / Linux)

```bash
python -m venv .venv
# Windows: .\.venv\Scripts\python.exe -m pip install -r services/api/requirements.txt
. .venv/bin/activate && python -m pip install -r services/api/requirements.txt
cp .env.example .env      # optional
python run.py             # 127.0.0.1:8000
```

`run.py` binds loopback only. For a LAN or hosted deployment put a TLS reverse
proxy in front of it; microphone capture requires a secure context
(`https://` or `http://127.0.0.1`).

## Environment and secrets

| Variable | Notes |
|---|---|
| `WISPR_API_KEY` | Server-only Wispr STT key. Never in browser code, the extension or Git. |
| `XAI_STT_API_KEY`, `XAI_TTS_API_KEY` | Optional alternate voice providers. |
| `GEMINI_API_KEY`, `XAI_LLM_API_KEY`, `OPENROUTER_API_KEY` | Optional routing models; the deterministic router is the fallback. |
| `DEMO_USE_MOCK` | Default `true`. Local mock portals for fill/demo flows. |
| `ALLOW_LIVE_SITES` | Default `false`. With `DEMO_USE_MOCK=false` it opens official pages **guide-only**. |
| `WHISPER_MODEL_DIR` | Model cache directory; use the compose volume in containers. |
| `SESSION_TTL_SECONDS`, `RATE_LIMIT_PER_MINUTE` | Demo-safety limits. |

Secret handling rules:

1. Put values only in the ignored `.env`, the platform secret store, or the
   container runtime environment. `.env.example` holds empty placeholders.
2. Rotate a key in the provider console if it was ever pasted into chat or a
   ticket, then update the environment.
3. Never put a key in `apps/web/*`, `apps/extension/*`, a PWA asset, a source
   map or a log line. `/v1/health` reports booleans, statuses and timestamps,
   never values.

## Health and readiness

- `GET /healthz` — process liveness plus `demo_mode`.
- `GET /v1/health` — `stt_providers` (`configured` / `ready` / `loading` /
  `unavailable` plus `last_success`), `tts_providers`, `whisper`, `locales`
  (STT vs reviewed UI vs read-aloud), `site_mode` and `llm`. A configured key is
  **not** reported as ready until a real transcription or synthesis succeeded.
- `GET /v1/locales` — the three language matrices.

## Logs and privacy

Application logs contain state IDs, event categories and masked prompts. Raw
audio, transcripts, OTP/PIN/password/CVV/Aadhaar/account numbers are never
logged. `/v1/*` responses are `Cache-Control: no-store`. If you add telemetry,
keep counts and masked states only.

## Rollback

1. `docker compose down` and re-run the previous image tag
   (`docker compose up -d --build` against the last tested commit).
2. Sessions are in memory, so a restart clears them; users must re-start a task.
3. Keep `WHISPER_MODEL_DIR` on a volume so rollback does not re-download the
   model.
4. If a provider key is the problem, unset it: the app intentionally boots and
   serves typed mode without any provider.

## Verified in this environment

- `docker compose config` / `docker compose up`: **NOT RUN** — Docker is not
  installed on this machine.
- Everything else in the gate list was run; see `reports/release-evidence.md`.
