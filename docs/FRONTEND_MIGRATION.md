# Frontend migration — vanilla JS to React

The FastAPI backend is unchanged. Everything below concerns `frontend/` and the
generated `apps/web/` output.

## Architecture

```text
frontend/
├── index.html                 # Vite entry: SEO metadata + crawlable intro
├── components.json            # shadcn/React Bits registry configuration
├── vite.config.ts             # dev proxy + single-entry production build
├── scripts/
│   ├── extract-registry.cjs   # writes an official registry item verbatim
│   └── verify-build.mjs       # fails the build on unserved output paths
└── src/
    ├── app/                   # App shell, providers, reducer
    ├── components/
    │   ├── backgrounds/CrystalizedBall/   # official React Bits source
    │   ├── layout/            # header, health chip
    │   ├── feedback/          # status, error and loading surfaces
    │   └── ui/                # button, card, badge, select, toggle, skeleton
    ├── features/
    │   ├── assistant/         # controller/provider and the assistant panel
    │   ├── consent/           # consent gate
    │   ├── conversation/      # stepper, bubbles, live transcript, answers
    │   ├── diagnostics/       # voice diagnostics
    │   ├── loader/            # CrystalizedBall loader
    │   ├── portal/            # demo-portal iframe bridge
    │   ├── privacy/           # notice, controls, helper sheet, actions
    │   ├── summary/           # review card + PDF generator
    │   └── voice/             # microphone, meter, engine badge, voice engine
    ├── hooks/                 # health, localization, loader timing
    ├── services/              # typed API client and runtime-module loaders
    ├── styles/global.css      # design system (tokens + components)
    ├── types/                 # API and runtime-module contracts
    ├── utils/                 # copy, masking, printing
    └── main.tsx
```

State lives in one reducer (`app/appReducer.ts`) plus one controller
(`features/assistant/AssistantProvider.tsx`). The controller owns the session,
the portal bridge and the voice engine, so no component holds a second copy of
the conversation or a second microphone.

## Feature mapping

| Vanilla behaviour | React implementation |
|---|---|
| Consent gate, language picker | `features/consent/ConsentGate.tsx`, `hooks/useLocalization.ts` |
| Copy loading, `/i18n/{lang}.json` | `hooks/useLocalization.ts` (fallback dictionary in `utils/copy.ts`) |
| Health chip, engine badge, polling | `hooks/useHealth.ts`, `components/layout/HealthChip.tsx`, `features/voice/EngineBadge.tsx` |
| Session start, turn loop, retry | `services/sessionService.ts`, `AssistantProvider` |
| Stepper and step notes | `features/conversation/ProgressStepper.tsx` |
| Privacy notice, private mode, slow mode, barge toggle | `features/privacy/*` |
| Microphone capture, VAD, endpointing, barge-in, TTS, STT fallback, mic test, device list, diagnostics | `features/voice/useVoiceEngine.ts` (+ `/audio.js` and `/packages/voice/*` at runtime) |
| Live transcript, typed composer, quick replies, digit keypad, "I'm done" | `features/conversation/*` |
| Portal iframe, field focus, fill/submit messages | `features/portal/usePortalController.ts`, `PortalPreview.tsx` |
| Masked summary, helper sheet, masked log | `features/summary/ReviewCard.tsx`, `utils/print.ts` |
| Service worker registration | `main.tsx` (production only) |
| Loader (new) | `features/loader/CrystalizedBallLoader.tsx` |

The old DOM contract is preserved on purpose: `#stepper`, `#step-note`,
`#prompt`, `#heard`, `#status`, `#text`, `#send`, `#digit-pad`, `#quick-replies`,
`.choice[data-command]`, `#sensitive-done`, `#portal-frame`, `#mic`,
`#mic-label`, `#meter`, `#engine-badge`, `#mic-error`, `#voice-diag`,
`#diag-list`, `#live`, `#barge-in`, `#lang`, `#consent-yes`, `#consent-lang`.
That keeps the existing Playwright flows (and the extension's expectations)
meaningful instead of replacing them with weaker checks.

## Backend connection

Development (`npm run dev` on `127.0.0.1:5173`) proxies
`/healthz`, `/v1`, `/i18n`, `/mock`, `/manifest.webmanifest`, `/sw.js`,
`/icons`, `/audio.js`, `/audio-worklet.js`, `/stt-policy.js`, `/site-open.js`
and `/packages/voice` to `http://127.0.0.1:8000`. Browser requests are always
relative; no API base URL is hardcoded in a component.

Production (`npm run build`) writes `apps/web/index.html`, `apps/web/app.js`
and `apps/web/styles.css`, leaves every backend-owned file in place and never
empties the directory. `scripts/verify-build.mjs` fails the build if the HTML
references `/assets/*`, if an entry file is missing, or if a preserved asset
disappeared.

## CrystalizedBall loader

The loader uses the official React Bits component, installed from the free
registry and written verbatim by `scripts/extract-registry.cjs`:

```bash
curl -fsSL https://reactbits.dev/r/CrystalizedBall-TS-CSS.json -o cb.json
node frontend/scripts/extract-registry.cjs cb.json \
  frontend/src/components/backgrounds/CrystalizedBall
```

It is a WebGL (ogl) shader whose whole palette is derived from the single
`color` prop; the app passes `#472D30` and the documented configuration. There
is no purple, pink or blue in the effect. Particle density drops to 4,000 on
small screens / low core counts, React Bits' own `prefers-reduced-motion`
handling freezes motion, a WebGL2 capability check plus error boundary falls
back to a static burgundy disc, and unmounting disposes the render target and
context. The loader is dismissed after the first prompt pack loads (650 ms
minimum, 4.5 s maximum), never waiting for speech.

## React Bits Pro Card 11

Blocked: `https://pro.reactbits.dev/api/r/pro/card-11.json` answers
`HTTP 401 {"error":"Unauthorized","message":"License key required…"}` because no
`REACTBITS_LICENSE_KEY` is available in this environment. No key was invented
and no retry loop was run. The registries are configured in
`frontend/components.json` and `frontend/.env.local` holds the placeholder, so
`npx shadcn@latest add @reactbits-pro/card-11` can be run once an entitlement
exists.

`features/summary/ReviewCard.tsx` is a clearly documented native equivalent of
Card 11's structure (line items, progress total, status stamp, PDF download)
built from real session data: portal metadata plus the server's value-free
helper sheet. It never shows an account number, OTP, PIN, password or Aadhaar,
and the PDF is generated locally from that same masked data.

## Design system

Tokens live at the top of `src/styles/global.css`: `--sage`, `--cream`,
`--coral`, `--burgundy`, `--deep-burgundy`, `--white`, opacity variants, a
4/8/12/16/20/24/32/40/56 px spacing scale, three radii and two shadows. There
are no gradients as decoration, no glass, no neon and no icon that carries no
meaning. Light theme only; the 56 px touch baseline is used for buttons, chips,
choices, digits and the composer.

## Verification

```bash
cd frontend && npm run typecheck && npm run build
cd .. && pytest -q tests/test_frontend_react.py
pytest -q
```

See `reports/frontend-migration-report.md` for the measured results, including
the skeleton bounding boxes, the PDF bytes, axe results and Lighthouse output.
