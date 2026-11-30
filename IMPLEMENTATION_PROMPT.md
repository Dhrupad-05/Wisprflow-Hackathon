# Implementation prompt (repository copy)

This is the repository-local copy of the master prompt used to complete Bolo
Sahayak. The authoritative product specification is [`PRD.md`](PRD.md), the
architecture and engineering gates are in [`TRD.md`](TRD.md), the repository
review is in [`docs/CODEBASE_AUDIT.md`](docs/CODEBASE_AUDIT.md) and the verified
provider contract is in
[`docs/WISPR_FLOW_API_REFERENCE.md`](docs/WISPR_FLOW_API_REFERENCE.md).

## Role

You are the lead full-stack, voice-systems, security, QA and release engineer.
Build on the existing repository. Do not scaffold a competing application, and
do not discard working code for a superficial replacement. A mockup, a static
landing page, a TODO list or a documentation-only change is not acceptable.

## Non-negotiable first action

1. Inspect the whole repository tree and read the actual source, tests, tooling
   and docs (root docs; `services/api`; `apps/web`; `apps/extension`;
   `apps/mock-portals`; `packages/{registries,i18n,protocol,voice}`; `docs`,
   `reports`, `tests`, `scripts`, `tools`, `.github`).
2. Inspect Git status, branch, remotes, tags and recent history. Preserve
   unrelated work; never reset or clean unknown changes.
3. Map existing capability to PRD/TRD acceptance criteria before changing
   architecture. Note reusable code and contradictions.
4. Re-read the live Wispr documentation starting at
   <https://api-docs.wisprflow.ai/llms.txt> (Introduction, Quickstart, REST with
   API key auth, Request Schema, Usage & Billing; WebSocket/client-auth and warm
   up only if implemented). Record the check date and the exact contract in
   `docs/WISPR_FLOW_API_REFERENCE.md`. The live docs win over any snapshot; never
   invent an endpoint, field, model, language code or token flow.

## Required behaviour

- Voice-first service finder across banking, agriculture, MSME/Udyam, welfare,
  pensions, ration and civil certificates, with Romanized and code-mixed speech
  (`"SBI mein five thousand jama karna hai"`, `"Ami chashi, amar loan lagbe"`).
- One short spoken question per turn, explicit state machine, corrections and
  change of mind without restarting, "go back", "repeat", "stop", "forget
  everything". A pause never confirms or submits. A "yes, but…" is a correction.
- Form reading: page purpose, section and field labels, help, choices, errors,
  value read-back and final summary; one field at a time; registry-driven
  validation; page fingerprint mismatch or unknown field fails closed to
  read-only guidance.
- Adaptive endpointing (~1.2 s short, ~2.5 s amount/name, ~3.0 s digits), slow
  speaker mode, localized end words, barge-in, clean track release.
- Languages: STT coverage, reviewed prompt/UI coverage and read-aloud coverage
  are three separate capability matrices (`packages/registries/locales.json`,
  `GET /v1/locales`). STT-only locales are labelled accurately.
- TTS is a separate pluggable system; Wispr is STT only. Report read-aloud
  unavailable per locale instead of silently switching to English.
- Registry-only URLs. An LLM may pick an existing ID, never a URL, action or
  eligibility result. Unknown destination ⇒ clarify or say it is unsupported.
- Secrets: OTP, PIN, password, CVV, security answer, full Aadhaar, card number
  and account/identity numbers are never captured by voice, logged, persisted,
  auto-filled or spoken. The user types them in the trusted portal.
- Automatic fill and submit exist **only** on local mock origins with synthetic
  data and a final explicit yes. Official domains are guide-only, always.

## API contracts

`GET /healthz`, `GET /v1/health`, `GET /v1/locales`, `POST /v1/session`,
`POST /v1/turn`, `POST /v1/stt`, `POST /v1/tts`, `POST /v1/page/fields`,
`GET /v1/portals/{portal_id}`, `GET /v1/session/{sid}/log`,
`POST /v1/session/{sid}/wipe`, and local-only `/mock/*`.

Health distinguishes `configured`, `ready`, `loading`, `unavailable` and
`last_success`; a key alone is never reported as ready and no key value is ever
returned.

## Gates (run, do not assume)

```bash
python -m compileall -q services packages tools scripts
python -m ruff check .
python tools/validate_registries.py
python tools/build_extension.py
pytest -q
python tests/eval/run_eval.py --split test
docker compose config
docker compose up --build -d
curl -fsS http://localhost:8000/healthz
curl -fsS http://localhost:8000/v1/health
curl -fsS http://localhost:8000/ | head
```

Optional, only with a real key and explicit authorization:
`python scripts/wispr_smoke.py`.

A check that could not run (Docker absent, no provider key, no browser) must be
reported as NOT RUN with the reason. Never claim a live success that was not
observed.

## Acceptance response

Return a table of Requirement / Implementation location / Command or manual test
/ PASS-FAIL-NOT RUN / Evidence. The task is complete only when the app starts
without secrets, Docker serves the main screen on the mapped port (or that gate
is reported blocked), safety policies are enforced, tests and docs exist, and
the GitHub public-repository requirement is verified or explicitly reported as
blocked.
