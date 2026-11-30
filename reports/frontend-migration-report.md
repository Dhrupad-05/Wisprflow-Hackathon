# Frontend migration report — React + TypeScript rewrite of Bolo Sahayak

Everything below was measured on this machine on 2026-11-30 with the built
`apps/web` output served by the unchanged FastAPI app on `http://127.0.0.1:8000`.
Commands and artefacts are named so each number can be re-checked.

## 1. Result summary

| Area | Evidence |
|---|---|
| Architecture | `frontend/` (React 19 + TypeScript 5.9 + Vite 7) is the source of truth; `apps/web/` is the generated build; `services/api/` untouched. |
| Migration | All 20 UI surfaces and every voice/portal/PWA behaviour live in React components — see §3. |
| Backend | 55 protected files re-hashed against the pre-migration baseline: **all match**; `git status` shows zero changes under `services/`, `packages/`, `apps/extension/`, `apps/mock-portals/`, `run.py`, `docker-compose.yml`, `services/api/Dockerfile`. |
| API integration | Real calls verified for `/healthz`, `/v1/health`, `/v1/locales`, `/v1/session`, `/v1/turn`, `/v1/session/{sid}/helper`, `/v1/session/{sid}/log`, `/v1/session/{sid}/wipe`, `/v1/portals/{id}`, `/v1/page/fields`, plus the dev proxy for all of them. |
| Design | Palette tokens only (`--sage`, `--cream`, `--coral`, `--burgundy`, `--deep-burgundy`, `--white`); screenshots in §6. |
| CrystalizedBall | Official spectrum-derived React Bits component running with `#472D30` on white; see §7 for the `theme`/filter detail. |
| React Bits Card 11 | **Blocked** — Pro registry answers `401 license required`. Native equivalent delivered; see §8. |
| PDF | Real file downloaded: 96,523 bytes, `%PDF-1.4`, embedded JPEG (`/Subtype /Image`, `/Filter /DCTDecode`), `%%EOF`, SHA-256 `726b18fe…bee6ffa`; contains no account number, OTP, PIN or Aadhaar. |
| Loading | Skeleton → final: rows Δ0.39 px height, card Δ0.39 px, page height Δ0 px (§9). |
| Performance | Lighthouse desktop **85 / 100 / 100 / 100**; mobile **60 / 100 / 100 / 100** (throttled). Root cause of the mobile figure is uncompressed transfer — §10. |
| SEO | Title, description, OG, Twitter, theme colour, `lang`, viewport, crawlable `<main>`; desktop+mobile SEO **100**. No canonical, no robots.txt/sitemap invented — §11. |
| Accessibility | axe-core (WCAG 2.1 A/AA tags): **0 violations** on the consent screen and the assistant screen; Lighthouse accessibility **100**. |
| Regression | `pytest -q` → **334 passed, 0 failed** (86 s), including the six re-pointed contract tests and 11 new browser tests. |
| Deployment | `python run.py` serves the new UI; dev proxy verified; **Docker not run** (not installed here) — §14. |

## 2. Architecture

```text
frontend/                     React source (npm, committed lockfile)
├── index.html                entry: SEO metadata + crawlable introduction
├── components.json           shadcn/React Bits registries (starter + pro)
├── vite.config.ts            dev proxy, single-entry build into ../apps/web
├── .env.example / .env.local React Bits key (gitignored)
├── scripts/extract-registry.cjs   writes a registry item verbatim
├── scripts/verify-build.mjs       fails the build on unserved output paths
└── src/
    ├── app/                  App.tsx, AssistantProvider.tsx, appReducer.ts
    ├── components/           backgrounds/CrystalizedBall, layout, feedback, ui
    ├── features/             assistant consent conversation diagnostics loader
    │                         portal privacy summary voice
    ├── hooks/                useHealth useLocalization useLoaderVisible
    ├── services/             apiClient sessionService runtimeModules
    ├── styles/global.css     design system
    ├── types/                api.ts runtime.ts
    ├── utils/                copy.ts mask.ts print.ts
    └── main.tsx
backend/README.md             ownership boundary for services/api
apps/web/                     generated: index.html, app.js, styles.css
                              preserved: audio.js, audio-worklet.js, stt-policy.js,
                              site-open.js, sw.js, manifest.webmanifest, icons/
```

No backend code was moved or duplicated; there is no second server and no new
route. `docs/FRONTEND_MIGRATION.md` documents the boundary and the component map.

## 3. Migration map

| Original vanilla behaviour | React implementation |
|---|---|
| Static consent gate + language select | `features/consent/ConsentGate.tsx`, `hooks/useLocalization.ts` |
| `/i18n/{lang}.json` copy load and fallback | `useLocalization` + `utils/copy.ts` |
| `renderProgress` stepper | `features/conversation/ProgressStepper.tsx` |
| Privacy notice, private mode, slow speech, barge toggle | `features/privacy/{PrivacyNotice,PrivacyControls}.tsx` |
| `startCapture`, VAD/endpointing, `Promise.race` mic races, barge-in monitor, Web Speech fallback, TTS, mic test, device list, diagnostics | `features/voice/useVoiceEngine.ts` (single owner) + `/audio.js`, `/packages/voice/*.js` loaded at runtime |
| `renderDigitPad`, quick replies, `choiceButton` | `features/conversation/{DigitPad,QuickReplies,AnswerTools}.tsx` |
| Typed composer and turn loop | `features/conversation/Composer.tsx`, `AssistantProvider.send` |
| Portal iframe + postMessage bridge + field focus | `features/portal/{usePortalController.ts,PortalPreview.tsx}` |
| Masked summary, helper sheet print, masked log | `features/summary/ReviewCard.tsx`, `utils/print.ts` |
| Service worker registration, manifest | `main.tsx` (production only); manifest/icons served unchanged |
| — (new) | `features/loader/CrystalizedBallLoader.tsx`, `features/summary/pdf.ts` |

The legacy DOM contract (`#stepper`, `#prompt`, `#heard`, `#status`, `#text`,
`#send`, `#digit-pad`, `#quick-replies`, `.choice[data-command]`,
`#sensitive-done`, `#portal-frame`, `#mic`, `#meter`, `#engine-badge`,
`#mic-error`, `#diag-list`, `#live`, `#barge-in`, `#consent-yes`, `#consent-lang`)
is preserved on purpose so the existing Playwright flows still test the shipped
app instead of being replaced by weaker assertions.

## 4. Backend integrity

```text
$ sha256sum -c "$LOCALAPPDATA/Temp/bolo/backend-baseline.sha256"
checked 55 files
(all OK — no mismatches printed)

$ git status --porcelain
 M README.md
 M apps/web/app.js
 M apps/web/index.html
 M apps/web/styles.css
 M tests/test_phase1_voice.py
 M tests/test_phase2_voice.py
 M tests/test_phase3_redesign.py
 M tests/test_phase4_upgrades.py
 M tests/test_phase8.py
 M tests/test_whisper_local.py
?? backend/  ?? docs/FRONTEND_MIGRATION.md  ?? frontend/
?? reports/lighthouse-desktop.json  ?? reports/lighthouse-mobile.json
?? scripts/verify-dev-proxy.sh  ?? tests/test_frontend_react.py
```

The 55 hashes cover `services/api/**`, `packages/**`, `apps/extension/**`,
`apps/mock-portals/**`, `run.py`, `docker-compose.yml` and the Dockerfile.
The running FastAPI process on port 8000 (started before the migration) keeps
serving after the rewrite — it now returns the React build.

## 5. API integration

Live, through the real server:

| Call | Result |
|---|---|
| `GET /healthz` | `{"status":"ok",…}` |
| `GET /v1/health` | `voice_ready: true`, `stt_ready: ["whisper_local"]`, `tts_providers.xai_tts.configured: true` |
| `GET /v1/locales` | 200, per-language STT/UI/read-aloud capabilities |
| `POST /v1/session` | session id, greeting, `progress {step,total}` |
| `POST /v1/turn` | `deposit → NARROWING`, `SBI → FORM_FILLING + OPEN_PORTAL`, amount `CONFIRMING_FIELD`, `yes → FILL_FIELD + AWAIT_USER_INPUT` |
| `GET /v1/session/{sid}/helper` | value-free helper sheet rendered as the review card |
| `GET /v1/session/{sid}/log` | masked log for the "Print masked log" action |
| `POST /v1/session/{sid}/wipe` | session cleared, UI returns to consent |
| `GET /v1/portals/{id}`, `POST /v1/page/fields` | portal metadata / field mapping used by the bridge |

Dev proxy (`npm run dev`, port 5173 → 8000), measured with
`scripts/verify-dev-proxy.sh`:

```text
/healthz 200 · /v1/health (real JSON) · /v1/locales 200 · /i18n/en.json (real JSON)
/packages/voice/vad.js 200 · /manifest.webmanifest 200 · /mock/sbi/deposit 200
<title>Bolo Sahayak — voice-first help with Indian public-service forms
```

Production uses the same relative paths (`fetch("/v1/health")`); no API origin
is hardcoded in a component.

Two client behaviours worth recording:

- `/v1/tts` is skipped when `/v1/health` reports `xai_tts` unconfigured, and a
  failed synthesis latches for the session so the browser voice takes over
  instead of re-requesting a 503 per prompt.
- Quick replies and the digit pad are disabled while a turn is in flight; before
  that, a fast second tap was silently dropped by the turn guard (a real bug the
  Bengali regression test exposed).

## 6. Design

Design tokens (top of `global.css`): `--sage #c9cba3`, `--cream #ffe1a8`,
`--coral #e26d5c`, `--burgundy #723d46`, `--deep-burgundy #472d30`, `--white`,
plus opacity variants of those six only. Spacing scale 4/8/12/16/20/24/32/40/56,
three radii, two shadows, 56 px touch baseline, light theme only. No gradients as
decoration, no glass, no neon, no icons without meaning, no emoji.

Screenshots (regenerate with the flows in `tests/test_frontend_react.py`):

| File | What it shows |
|---|---|
| `reports/after-loader.png` | CrystalizedBall loader, white full-screen, centred burgundy sphere |
| `reports/after-consent-desktop.png` | Consent gate, 1440×900 |
| `reports/after-desktop-1440.png` | Assistant + stepper + privacy notice + demo portal, 1440×900 |
| `reports/after-review-card.png` | Review card with real session data + PDF button |
| `reports/after-mobile-390.png` | Single column, portal below the assistant, 390×844 |

Overflow measured at 1440 and 390: `scrollWidth − innerWidth = 0` on both.
The demo portal iframe is deliberately the unchanged mock page (its own blue
"Submit demo form" button belongs to `apps/mock-portals/`, which is protected).

## 7. CrystalizedBall loader

Source: official free registry item `@react-bits/CrystalizedBall-TS-CSS`,
downloaded and written verbatim by `frontend/scripts/extract-registry.cjs` into
`frontend/src/components/backgrounds/CrystalizedBall/` (49 KB `.tsx` + CSS,
`ogl@1.0.11`). Every colour in the shader is derived from the single `color`
prop — there is no hardcoded palette — so `color="#472D30"` is the only hue the
effect receives.

Two documented details were required to keep the requested burgundy on white:

- `theme="light"` — the component's own prop (declared in
  `CrystalizedBallProps`). Its default `dark` theme composites additively, which
  turns every hue into a pale glow on a white page; the ink theme is the one
  designed for light backgrounds.
- `.loader__ball { filter: brightness(0.42) saturate(1.8) contrast(1.1) }` —
  the ink theme is tuned for pastel washes (it normalises the hue and scales it
  down), so the output is darkened in CSS rather than editing the extracted
  component.

Density and safety: 15,000 particles on a capable desktop, 6,000 on a coarse
pointer, 4,000 on small screens or ≤4 cores; WebGL2 **and** a non-software
renderer are required, otherwise the static burgundy mark is shown (SwiftShader
lighthouse runs take that path, `reports/lighthouse-*.json`); React Bits' own
`prefers-reduced-motion` handling freezes motion; an error boundary degrades to
the static mark; unmounting disposes the render target and loses the context.
The ball starts on the frame after first paint so it never delays FCP. Verified
on a GPU-backed Chromium: `loader stage: {'ball': True, 'fallback': False}`.

Lifecycle: loader first paint → i18n for the selected language → consent gate
mounted underneath (inert) → overlay removed after a 650 ms minimum, 4.5 s
maximum; speech readiness is never awaited.

## 8. React Bits Pro Card 11 — blocked

```text
$ curl -sS -o /dev/null -w '%{http_code}' https://pro.reactbits.dev/api/r/pro/card-11.json
401
$ curl -sS https://pro.reactbits.dev/api/r/pro/card-11.json
{"error":"Unauthorized","message":"License key required…"}
```

One probe, no retries learned the entitlement is missing; no key was invented.
`frontend/components.json` carries the documented `@reactbits-starter` /
`@reactbits-pro` registries with `Authorization: Bearer ${REACTBITS_LICENSE_KEY}`,
and `frontend/.env.local` (gitignored) holds the placeholder, so
`npx shadcn@latest add @reactbits-pro/card-11` works once a real key exists.

Native equivalent (`features/summary/ReviewCard.tsx`, documented as an
adaptation, not the official block): Card 11's structure — titled card, line
items, progress total, status stamp, download action — built from real session
data only (portal metadata + the server's value-free helper sheet). No invoice
id, amount, paid status or payment activity is invented. Rendered rows for the
deposit flow: Service `deposit`, Demo portal `SBI-style Deposit (DEMO)`,
Account number `Typed by you`, Amount `Confirmed`, OTP `Typed by you`,
Progress `3 / 4`, status "Waiting for your explicit yes".

PDF (`features/summary/pdf.ts`): a 2× canvas of the same masked rows → JPEG →
PDF 1.4. Measured: 96,523 bytes, `%PDF-1.4`, `/Subtype /Image`,
`/Filter /DCTDecode`, `%%EOF`; card and PDF text contain no `12345678901`,
no `123456`. Saved as `reports/sample-summary.pdf`.

## 9. Loading states and skeletons

Real asynchronous states, not decoration: localization, health, session start,
turn processing, helper sheet, portal metadata, portal iframe, PDF generation.
Skeletons reuse the final component's box (same padding, row height and border),
so the swap does not move anything. Measured in the browser while
`/v1/session/{sid}/helper` was delayed 1.5 s in-page:

| Box | During | After | Δ |
|---|---|---|---|
| review rows | 482.03 × 235 px at x 788.95 | 482.03 × 234.61 px at x 788.95 | 0.39 px (height), 0 px (x/width) |
| review card | 532.03 × 561.28 | 532.03 × 560.89 | 0.39 px |
| step note (above) | 1152 × 22.84 at y −249.25 | identical | 0 px |
| document height | 1803 px | 1803 px | 0 px |

`reports/frontend-metrics.json` holds the raw numbers and the PDF digests. The
same test fails if any box moves more than 2 px, so this is enforced, not just
observed.

## 10. Performance

Build output (`npm run build`, single entry as the backend requires):

```text
apps/web/app.js       371,475 B (117.0 kB gzip)
apps/web/styles.css    20,679 B (4.5 kB gzip)
apps/web/index.html     4,308 B (1.5 kB gzip)
```

Images: the app's own imagery is the PWA icons already in `apps/web/icons/`;
they are referenced with explicit sizes and are not lazy-loaded (they are the
install/OG image). No new raster assets were added.

Lighthouse 12, headless Chrome, unchanged server on port 8000:

| Run | Perf | A11y | Best practices | SEO | FCP | LCP | CLS | TBT |
|---|---|---|---|---|---|---|---|---|
| Desktop (`--preset=desktop`) | **85** | 100 | 100 | 100 | 0.6 s | 0.7 s | 0.01 | 330 ms |
| Mobile (default throttling) | **60** | 100 | 100 | 100 | 2.9 s | 3.3 s | 0.012 | 1,730 ms |

Two consecutive runs of the same build on the same machine gave desktop
84–85 and mobile 60–62, with mobile TBT between 1,230 ms and 1,730 ms — the
headline numbers move by a few points, FCP/LCP/CLS did not.

Raw reports: `reports/lighthouse-desktop.json`, `reports/lighthouse-mobile.json`.

Findings, stated plainly:

- The only long task is one ~400 ms `app.js` evaluation (`scriptEvaluation`
  dominates main-thread time). It is the single-bundle constraint: the backend
  exposes `/app.js` and no `/assets/*` route, so the React runtime, the app and
  `ogl` must arrive in one file and be evaluated together.
- `curl` shows the server sends `content-length: 371443` with **no
  `content-encoding`**. On the throttled mobile profile that transfer alone is
  ~1.9 s, which is the bulk of the 2.9 s FCP. Adding `GZipMiddleware` (or a
  reverse proxy with compression) is a one-line backend change and is **not**
  applied, because this task forbids backend edits.
- A before/after Lighthouse comparison is not possible: the vanilla frontend is
  no longer served anywhere, and the brief forbids re-serving it. Only the
  after numbers are measured.

## 11. SEO

Present in `apps/web/index.html`: descriptive `<title>`, meta description,
`theme-color #472d30`, `color-scheme light`, `robots`, `og:type/site_name/title/
description/locale/image/image:alt`, `twitter:card/title/description`, manifest
and icon links. The `<div id="root">` also ships a crawlable `<main>` with H1, an
accurate explanation of the voice-first workflow, what it does, and the demo
limits — so a reader without JavaScript, and a crawler, get real content instead
of an empty root.

Deliberate omissions:

- No `rel="canonical"`: no production domain is confirmed for this deployment.
- No `robots.txt`/`sitemap.xml`: `services/api` is protected and serves no such
  route, so claiming them would be false. Add them at the host/proxy layer.
- No structured data: the product has no ratings, prices, addresses or reviews
  to describe, and inventing them would be misleading.

## 12. Accessibility

- axe-core 4.10 (`wcag2a`, `wcag2aa` tags), injected from
  `frontend/node_modules/axe-core/axe.min.js` through a CDP evaluation because
  the app ships `script-src 'self'`: **0 violations** on the consent screen and
  on the assistant screen (test fails on any violation).
- Lighthouse accessibility 100 on both profiles.
- Muted text was raised from 62 % to 75 % deep-burgundy opacity after axe found
  three contrast failures; the fix is in `--ink-faint`, not in the test.
- 56 px touch baseline on mic, send, mic test, helper, chips, choices and digits
  (asserted at 48 px minimum in the responsive test).
- Skip link now targets the element that exists on the current screen
  (`#consent-gate` or `#app`); Lighthouse had flagged the dead `#app` target.
- Live regions: `#status` (raw dialog state, polite), visible localized status
  line, `#live` transcript, loading announcements with `role="status"`.
- `prefers-reduced-motion` disables the loader motion and all transitions;
  focus-visible rings everywhere; `aria-current` on the stepper.

## 13. Tests

```text
$ pytest -q
334 passed, 3 warnings in 86.30s
```

New browser suite `tests/test_frontend_react.py` (11 tests): build contract and
preserved assets, served SEO/crawlable content, loader (white, centred, ball or
documented fallback, then dismissed), skeleton bounding boxes, PDF download
content, axe on two screens, five viewports (1440×900, 1280×800, 768×1024,
390×844, 360×800) with overflow, touch targets and console-error checks, and
private-mode masking + session wipe.

Six existing tests asserted against the old bundle's bytes; only those frontend
assertions were re-pointed at the React sources, keeping the same guarantees:
`test_phase1_voice` (no fixed mic timer, `HARD_MAX_MS`, Web Speech entry),
`test_phase2_voice` (barge-in wiring, `#live`, `#barge-in`, `.live-input`),
`test_phase3_redesign` (stepper/digit pad/quick replies ids, `aria-current`,
56 px targets, reduced motion, focus-visible), `test_phase4_upgrades`
(language switch, prompt_lang, digit correction, helper print, service worker),
`test_phase8` (aria labels, touch targets, and `node_modules` excluded from the
secret scan), `test_whisper_local` (single mic banner, release-before-Web-Speech
order, whisper-empty branch, STT error policy). No assertion was deleted or
relaxed; the engine badge keeps stable English engine names (with the localized
wording as its accessible label) because that is the behaviour those flows pin.

## 14. Deployment

- `python run.py` on port 8000 serves the React build (`GET /` → new HTML,
  `/app.js` 371,475 B, `/styles.css` 20,679 B, `/healthz`, `/v1/*`, `/mock/*`).
- Dev: `python run.py` + `cd frontend && npm run dev` (5173, proxy verified in §5).
- Build: `cd frontend && npm run typecheck && npm run build` → `apps/web/`
  (generated files are committed, so the existing image needs no Node).
- **Docker was not run: Docker is not installed on this machine.** The Dockerfile
  and Compose file are untouched, and because `apps/web/` is committed the image
  needs no build step for the frontend — but that is reasoning, not a test.

## 15. Files

Created (frontend): `frontend/package.json`, `package-lock.json`,
`tsconfig.json`, `tsconfig.app.json`, `tsconfig.node.json`, `vite.config.ts`,
`index.html`, `components.json`, `.env.example`, `.env.local` (gitignored),
`.gitignore`, `scripts/verify-build.mjs`, `scripts/extract-registry.cjs`,
`components/backgrounds/CrystalizedBall/{CrystalizedBall.tsx,CrystalizedBall.css}`,
`src/**` (app, components, features, hooks, services, styles, types, utils,
`main.tsx`).

Created (elsewhere): `backend/README.md`, `docs/FRONTEND_MIGRATION.md`,
`tests/test_frontend_react.py`, `scripts/verify-dev-proxy.sh`,
`reports/{frontend-migration-report.md,frontend-metrics.json,lighthouse-desktop.json,lighthouse-mobile.json,sample-summary.pdf}`
and the six `reports/after-*.png` screenshots.

Modified: `apps/web/{index.html,app.js,styles.css}` (generated), `README.md`
(new frontend section and gate step), and the six test files listed in §13.

Dependencies added (`frontend/package.json`): runtime `react`, `react-dom`,
`ogl`; dev `vite`, `@vitejs/plugin-react`, `typescript`, `@types/react`,
`@types/react-dom`, `@types/node`, `axe-core`. Nothing removed; no backend
dependency changed.

## 16. Incomplete or limited

1. **React Bits Pro Card 11** — not installed: 401 without a license key. Native
   equivalent shipped and labelled as such (§8).
2. **Mobile Lighthouse 60** — driven by uncompressed transfer of a single
   required bundle; the fix belongs in the backend (gzip) or a proxy, both out of
   scope here (§10).
3. **No before/after Lighthouse pair** — the old UI cannot be served any more.
4. **Docker** — not run, not installed.
5. **Voice** — the mic itself was not exercised in an automated test (headless
   Chromium has no device); the STT/TTS wiring is covered by the existing
   whisper/barge-in tests and the engine badge flows, and the manual session used
   typed input.
6. **Loader under a real GPU** was verified in a GPU-backed Chromium only; the
   software-renderer path intentionally shows the static mark.
7. **Screenshots** were captured after the final build, but a screenshot is not
   an interaction test: hover, focus rings, the intro animation frames and the
   Hindi/Bengali layouts were reviewed in the strings and tests rather than
   photographed.
