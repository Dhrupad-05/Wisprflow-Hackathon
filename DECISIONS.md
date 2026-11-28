# Decisions

- 2026-11-27: Use FastAPI plus a static browser client because the workspace had no starter code and this keeps demo startup reliable without a Node install.
- 2026-11-27: Treat the documented mock portals as the only submission targets; real banking and government automation is out of scope for safety.
- 2026-11-27: Use deterministic keyword routing when LLM credentials are absent; it preserves the safety gate and makes tests reproducible.
- 2026-11-27: Keep amounts as safe session data but mask them in activity logs; this follows the architecture's masked-log requirement.
- 2026-11-27: Browser SpeechSynthesis is the default TTS because it requires no secret and works offline; missing Indic voices are surfaced in the UI.
- 2026-11-27: ~~The original Wispr intake was removed after the provider became unavailable; xAI STT/TTS are now the server-side voice pipeline, with browser speech as a fallback.~~ **Superseded on 2026-11-28.** The Wispr REST adapter is present and first in `STT_ORDER`; the removal note described an earlier branch, not this checkout. See `docs/WISPR_FLOW_API_REFERENCE.md`.
- 2026-11-27: Phase 0 fixed decisions intentionally keep one FastAPI process and a plain ES-module client; this deviates from the TRD React/Vite suggestion so a clean machine needs Python only.
- 2026-11-27: Phase 8 uses strict same-origin behavior instead of permissive CORS, with an environment-configurable rate limit and CSP headers applied by middleware.
- 2026-11-27: Phase 9 proceeds at the user's request while Phase 8's axe-core and throttled-CDP checks remain explicitly listed as not verified live.
- 2026-11-28: Mock mode is the default (`DEMO_USE_MOCK=true`). Live navigation requires `DEMO_USE_MOCK=false` **and** `ALLOW_LIVE_SITES=true`, and remains guide-only: fill and submit are refused unless the page origin is `localhost`/`127.0.0.1`.
- 2026-11-28: Account numbers are sensitive by default, matching identity data. The registry marks `account_no` `sensitive: true, voice_allowed: false`; the dialog never parses a sensitive field from speech and only stores a `typed_by_you` marker. The old voice-dictated account path was removed, and its tests were rewritten to the typed flow.
- 2026-11-28: Provider readiness is separate from configuration. `/v1/health` reports `configured`/`ready`/`loading`/`unavailable` plus `last_success`; `ready` requires a real success. A key alone never turns on the voice chip.
- 2026-11-28: Locale support is three matrices (STT, reviewed UI, read-aloud) in `packages/registries/locales.json`. STT-only languages are exposed but not selectable and never called fully supported.
- 2026-11-28: The FastAPI + static-client architecture is kept; a React/Vite migration would not improve any measured gate in the demo window.
