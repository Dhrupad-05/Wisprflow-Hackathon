# Bolo Sahayak — Product Requirements Document (PRD)

**Document status:** Build-ready product specification  
**Date:** 28 November 2026  
**Product:** Bolo Sahayak — voice-first assistant for Indian public services and guided portal completion  
**Primary pilot context:** One district in West Bengal, delivered with a panchayat or Common Service Centre (CSC)

---

## 1. Product summary

Bolo Sahayak helps a person who can speak but is uncomfortable reading, typing, or navigating English-heavy websites complete a digital-service journey in a language they understand. The person describes the outcome they need. Bolo Sahayak identifies the service area, narrows the choice through short spoken questions, opens an approved destination, reads the page/form fields aloud, accepts answers, checks and reads values back, and asks for explicit confirmation before any permitted demo submission.

The core product is not a chatbot that explains government services. It is a **voice-led service-navigation and guided form-completion system** that owns the transition from “I need help” to “I understand what the form is asking and what happens next.” The screen is a supporting surface for privacy, visual confirmation, and user-controlled secrets—not the primary interface.

### Non-negotiable product principles

1. **Voice-first, not voice-only.** Spoken interaction is the default; large tap targets and typed/tap fallback are required for noise, privacy, microphone failure, and secrets.
2. **User remains in control.** No money movement, authentication, or sensitive confirmation is delegated to Bolo Sahayak.
3. **Never guess important values.** Low-confidence intent, unclear amounts, digit strings, identity data, and eligibility facts must be clarified and read back.
4. **Reroute without restarting.** A correction or change of mind updates the current journey and preserves confirmed, non-sensitive context.
5. **Local language first.** Prompts, field names, choices, confirmation, errors, and read-aloud must use the selected language where a reviewed translation and speech voice exist.
6. **Honest capability reporting.** Speech recognition, translation, and text-to-speech are distinct capabilities. The UI must not claim a locale is fully voice-supported just because STT can transcribe it.
7. **Registry-driven portals.** Portal metadata, field labels, validation rules, supported actions, and domain permissions are editable without changing dialog-engine code.
8. **Safe by default.** The application starts without provider secrets; live provider features are optional and visibly report missing configuration.

## 2. Problem and target users

### Problem

Many first-generation internet users in India conduct their daily lives in Bengali, Hindi, or another regional language but encounter English-heavy bank, government, and scheme portals. Finding the right department, selecting the correct scheme, identifying the right form, and entering unfamiliar fields creates a dependency on cyber cafes, relatives, or intermediaries. Users may pay for basic assistance and disclose Aadhaar, account, and other personal information to someone else. Others abandon applications entirely.

### Primary users

- Small and marginal farmers looking for agriculture credit, Kisan Credit Card (KCC), PM-KISAN information, or related services.
- Daily-wage workers and micro-entrepreneurs looking for banking, MSME, Udyam, or welfare services.
- Elderly, widowed, and disabled people who need pension, ration, or civil-service assistance.
- Women and first-generation smartphone users who can speak comfortably but do not confidently operate text-heavy portals.

### Secondary users

- Panchayat and CSC operators who help residents complete digital tasks.
- Family members who currently provide informal digital assistance.
- Field partners who need a safe way to explain the service without collecting users’ credentials.

### Initial locale and device assumptions

- Pilot: Bengali-speaking users in rural West Bengal, with Hindi, English, and Bengali/code-mixed utterances included in baseline testing.
- Devices: entry-level and mid-range Android smartphones, variable network quality, inexpensive microphones, and noisy shared environments.
- User literacy: no assumption that a user can read English labels or type a long answer.
- Connectivity: degraded or intermittent connectivity must not destroy the session. Offline/local STT may support a limited language set, but the product must clearly indicate its actual coverage.

## 3. Product goals and measurable outcomes

### Primary outcome

Increase the proportion of first-time users who can independently reach the correct service and complete a safe, understandable application or guided task without handing sensitive data to an intermediary.

### Product success metrics

| Metric | Definition | Initial target | Measurement method |
|---|---|---:|---|
| Routing accuracy | Correct service route on first or second attempt | ≥90% | Held-out multilingual intent benchmark and pilot task coding |
| Task completion | Voice-started tasks reaching the intended final state | Establish baseline, then improve materially | Funnel events with sensitive values excluded |
| Simple-task duration | Time from task start to final review for an explicitly scoped simple flow | <90 seconds target | Client timestamps; exclude provider outages and authentication time |
| Unassisted completion | First-time users completing without operator/family intervention | Improve by cohort | Facilitated pilot observation |
| Correction recovery | Users who change intent and still complete without restarting | ≥95% of tested correction scenarios | Scripted and observed tests |
| Amount transcription correctness | Correct normalized amount after confirmation | 100% before any permitted submit | Readback and deterministic value tests |
| Sensitive-data handling | OTP/PIN/password/CVV/full Aadhaar captured, logged, or auto-filled by Bolo | 0 | Security test suite, log inspection, browser tests |
| Private-mode success | Users can complete a private step without audible disclosure | ≥95% usability target | Pilot observation and privacy-flow tests |
| User trust | User reports understanding what was filled and what happens next | Baseline, then improve | Short post-task survey in preferred language |
| Real-world outcomes | Scheme enquiries/applications and reduced reliance on paid intermediaries | Pilot-specific baseline and follow-up | Partner records and user survey; do not infer causation from app events alone |

Targets are product goals, not evidence of current performance. The current repository contains an intent evaluation result of 91.96% exact accuracy on its recorded test split; that metric is not equivalent to real-world completion or routing performance and has known weaker MSME and Bengali scores.

## 4. User journey and product layers

### Layer A — Central service finder

The user says what they need in natural speech, for example:

- “Ami chashi, amar loan lagbe.”
- “Mujhe pension ke liye apply karna hai.”
- “SBI mein paanch hazaar jama karna hai.”

The system must:

1. Detect or respect the selected language and handle transliteration and code-mixing.
2. Extract the user’s goal, named institution, named scheme, location/jurisdiction if relevant, and confidence.
3. Route to one of the editable service domains: banking, agriculture, small business/MSME, social welfare, ration, pensions, civil certificates, or other configured domains.
4. If an institution or scheme is named, resolve it through the registry; never synthesize a portal URL from a model response.
5. If the route is ambiguous, offer no more than three clear choices and read them aloud.
6. Explain whether the destination is an official information page, an authenticated portal, or a local demo portal.

**Acceptance criteria**

- For the supported baseline utterance corpus, first/second-attempt route accuracy is at least 90% on a held-out set.
- Unknown requests result in a clarifying question or safe “not supported” answer, not an invented department or URL.
- Every route includes a confidence value and a reason code in internal diagnostics, without storing raw sensitive speech.
- A named bank such as SBI resolves only to the matching registered entry.

### Layer B — Sub-layer narrowing and correction

The system asks one short, spoken question at a time, such as “Savings account, current account, or loan?”

Requirements:

- Maintain a session state machine with explicit allowed transitions.
- Keep non-sensitive, confirmed entities when a user changes direction.
- Treat corrections such as “Actually I want to deposit money” as a route change, not a new session.
- Re-run route resolution after material corrections and revalidate the destination.
- Allow “go back,” “repeat,” “stop,” and “forget everything.”
- Do not interpret a silence/pause as a yes, a completed field, or permission to submit.
- Never ask multiple independent questions in one spoken prompt unless the user explicitly requests a combined choice.

**Acceptance criteria**

- All supported correction utterances route correctly in English, Hindi, Bengali script, and code-mixed Romanized speech.
- Session state is preserved for non-sensitive values when a user changes service.
- A route change invalidates incompatible pending fields and requires new readback/confirmation where appropriate.

### Layer C — Voice form assistant

Once a supported destination is open, Bolo Sahayak reads the form purpose and each permitted field aloud in the selected language. It asks for one value at a time, parses the answer, validates it, and reads it back.

Field lifecycle:

`DISCOVERED → EXPLAINED → AWAITING_VALUE → PARSED → VALIDATED → READ_BACK → USER_CONFIRMED → FILLED (mock/demo only)`

A correction returns the field to `AWAITING_VALUE`. A low-confidence result cannot advance. For a critical value, the user must confirm the readback. For amounts, read the normalized value clearly, including currency and grouping. For digit strings that are permitted to be spoken, read digits individually; for financial account numbers and identity numbers, default to user typing/tapping rather than voice capture.

**Field types**

- Short text, name, address, district, block, village.
- Enumerated choices and yes/no questions.
- Dates, amounts, phone number, and other structured values with locale-aware parsing.
- Sensitive fields: account numbers, Aadhaar, PAN, OTP, PIN, passwords, CVV, security answers, card numbers, and other identity/authentication/financial secrets. Sensitive fields are never sent to Wispr as a separate context field, never stored in Bolo logs, never filled by the extension, and never spoken aloud in shared mode. OTP/PIN/password/CVV are always entered directly by the user into the destination’s trusted UI.

**Acceptance criteria**

- The user hears the field label, a simple explanation, and a readback of every non-sensitive value.
- The UI highlights the active field and visibly masks sensitive values.
- Field validation is driven by the portal registry and must be versioned/tested against a mock page.
- The app cannot proceed to final review with invalid or unconfirmed required values.
- No auto-fill or submit action is emitted for sensitive fields or production banking/government portals.

## 5. Voice-first interaction requirements

### Speech capture and endpointing

- Capture mono PCM audio and normalize to 16 kHz PCM16 WAV for the Wispr REST adapter.
- Use a VAD/energy meter and adaptive endpointing. Starting thresholds: ~1.2 seconds for short acknowledgements, ~2.5 seconds for amount/name answers, and ~3.0 seconds for digit strings. These are tunable defaults, not fixed universal truths.
- Offer a slow-speaker setting that increases the pause window.
- Support explicit end words such as “bas” and “ho gaya,” localized through language packs.
- A pause can cause a provisional transcript/readback only. It can never submit or authorize an action.
- If confidence is low, the transcript is empty, or numeric parsing is ambiguous, ask again.
- Support barge-in: the user can interrupt spoken prompts to correct or stop the assistant.

### Speech-to-text (STT)

- Wispr Flow REST is the preferred cloud STT adapter when a valid server-side API key is configured.
- The application must run without that key. In the baseline demo, use the local fallback configured in the current project or a typed path; report which engine actually produced the transcript.
- Do not expose a Wispr organization API key to browser JavaScript, extension storage, HTML, logs, source maps, or a mobile binary.
- Provide a configurable list of Wispr-recognized language codes. Do not hardcode the product to only en/hi/bn, and do not invent an exhaustive support list if the provider docs do not publish one.
- Code-mixed utterances need dedicated QA data. A single selected language may constrain recognition; use auto-detection or a validated multi-language candidate configuration for mixed speech.

### Text-to-speech (TTS) and read-aloud

Wispr transcription API is not a TTS engine. Bolo Sahayak must use a separate, pluggable TTS provider or supported on-device/browser voices.

- Read all navigation prompts, choices, field labels, explanations, readbacks, error states, and final summaries aloud.
- Maintain per-locale TTS capability detection; do not claim “voice ready” when only STT is configured.
- Support voice selection, rate control, repeat, stop, and barge-in.
- If no usable TTS voice exists for the selected locale, offer a clearly stated fallback: a different available voice, a reviewed alternate language, or a helper/tap flow. Never silently switch to English.
- No external translation may be fabricated or treated as reviewed. Locale text must come from reviewed language packs or a translation capability with user-visible quality boundaries and appropriate caching/privacy controls.

### Language coverage

The product must support every language available to the connected Wispr API account as transcription input, subject to confirmation by the provider’s current official language documentation and live integration tests. The API docs accept ISO 639-1 language codes but do not expose a complete exhaustive list in the request schema.

Separate three matrices:

1. **STT coverage:** language codes accepted by Wispr and validated on representative speech.
2. **UI/prompt coverage:** reviewed translations for all visible/spoken assistant copy.
3. **TTS coverage:** a tested voice and pronunciation quality for reading the selected locale.

A language is “fully supported” in product UI only when the relevant recognition, prompt translation, and speech-output requirements are met. STT-only support must be labelled accurately.

## 6. Privacy, security, and user control

### Privacy checkpoint

Before collecting or presenting sensitive details, the assistant asks whether anyone is close enough to hear. If yes, switch to private mode:

- Recommend earphones for spoken prompts; never speak account/identity/authentication values aloud.
- Move secret-entry to trusted tap/keyboard UI.
- Mask account/identity values on screen and in every event log.
- Offer “stop speaking” and a clear session wipe.
- Do not use voiceprint as authentication.

### Secret handling

The following are categorically forbidden in Bolo microphone capture, LLM prompts, Wispr context, application logs, analytics, session history, and auto-fill actions: OTP, PIN, password, CVV, security answer, full Aadhaar, card number, and other authentication tokens. The system must actively instruct the user not to speak them and provide a direct input control on the real destination.

Account numbers and identity numbers are treated as sensitive even if a particular mock schema currently marks them otherwise. Prefer direct user entry. If a mock test requires synthetic account data, use test fixtures only and mask it everywhere outside the controlled test form.

### Submission policy

- No real bank transfer, deposit, withdrawal, payment, loan disbursement, or government filing is executed by Bolo Sahayak.
- Production bank and government portals are navigation/coaching destinations only. Bolo may open the registry-approved HTTPS URL, explain the page, highlight a non-sensitive field if safe, and read public labels; it must not fill financial/identity data or click submit on a live portal.
- Any automatic form fill or submit is allowed only on a local, explicitly marked mock portal.
- Real authentication and final transaction approval remain with the bank/government site and the user.
- A spoken “haan” is not a substitute for bank authentication or transaction controls.

### Data lifecycle

- Audio exists in volatile memory only for the duration of the transcription request; never persist raw audio by default.
- Do not log raw transcript text. Log event IDs, route IDs, state transitions, masked summaries, provider metadata, and error codes only.
- Session state expires using a configurable TTL and is deletable immediately.
- Encrypt transport with HTTPS outside localhost; protect secrets at rest in deployment secret management.
- Set conservative request limits, provider timeouts, per-user quotas, and abuse controls.
- Maintain an auditable inventory of data fields sent to each external provider. Send only what is needed for transcription; avoid unnecessary dictionary/context content.

## 7. Portal and scheme registry requirements

The registry is the source of truth for:

- Service ID, category, description, jurisdiction, language labels, eligibility caveats, and official destination.
- Allowed HTTPS domains and expected portal behavior.
- Mock route, schema version, DOM field selectors, data type, validation, sensitivity classification, and field instructions.
- Supported actions: `OPEN_SITE`, `GUIDE_FIELD`, `FILL_MOCK_FIELD`, `REQUEST_USER_INPUT`, `SHOW_REVIEW`, `SUBMIT_MOCK`.
- Last verified date, page fingerprint, registry owner, and change notes.

Rules:

- URLs must never come from an LLM-generated string. A model may propose a registry ID only; deterministic server code validates it and resolves the URL.
- Registry changes must pass schema validation and matching mock-portal tests.
- If the live portal does not match the known page map/fingerprint, stop automated assistance, explain the mismatch, and offer read-only navigation.
- Scheme eligibility is not guaranteed. Ask only necessary facts, clearly state that the official authority decides eligibility, and link/open the official registered destination.

## 8. Initial supported journeys

Pilot-ready journeys should focus on complete, explainable flows rather than a large menu of untested links:

1. Farmer asks for a loan → agriculture/banking route → KCC or registered bank option → short clarification → official information destination or KCC mock → field read-aloud, validation, masked review.
2. Farmer asks about PM-KISAN → scheme finder → explain what the official portal asks → open verified PM-KISAN destination; no false eligibility guarantee.
3. Pension or ration help → identify applicable service and jurisdiction → read fields aloud → mock guided form and official handoff.
4. Small business/MSME → clarify Udyam/MSME loan vs bank loan → registered scheme/portal destination and guided mock form.
5. Bank deposit demo → identify named bank and deposit intent → open local SBI-style mock portal → synthetic account/amount values only → readback and final “haan” → submit mock; no actual transfer or deposit.

## 9. Non-goals and exclusions

- Replacing banks, government identity systems, or official authentication.
- Acting as a financial adviser or making loan/benefit eligibility decisions.
- Guaranteeing that a user qualifies for a scheme or that an application will be approved.
- Capturing or storing credentials/OTPs/PINs.
- Arbitrary cross-origin browser automation or DOM mutation on live banking/government sites.
- A general web-search chatbot that invents portal links.
- Claiming all 100+ Wispr transcription languages have reviewed translations and supported TTS automatically.

## 10. Accessibility and usability

- Mobile-first, low-bandwidth, responsive layout; one primary action at a time.
- Large touch targets (minimum 48 CSS px; 56 px is the project baseline target).
- Strong contrast, clear focus outline, semantic labels, screen-reader support, and reduced-motion handling.
- Avoid dense text, unexplained acronyms, complex menus, and English-only error messages.
- Use familiar language, short sentences, localized numbers/currency, and repeatable instructions.
- Provide a “what I heard” transcript only where safe; allow correction before processing.
- Keep typed fallback visible but secondary, never punish users when voice does not work.

## 11. Release plan

### Phase A — Reliable demo baseline

- Keep the current FastAPI/static-web architecture unless there is measured reason to migrate.
- Resolve Wispr code/docs drift; implement real REST calls and secretless fallback.
- Ship a single-command Docker build with no `.env` dependency and a working main screen.
- Force local mock portals for all demo submissions.
- Fix account-number sensitivity and production-page fill restrictions.
- Validate registry contents, generated icons, docs, and tests.

### Phase B — Pilot-quality Bengali/Hindi/English

- Native-speaker review of all prompts and field labels.
- Human testing with target users in noisy/low-end-device conditions.
- Improve STT/intent/amount evaluation for code-mixing and disfluencies.
- Add resilient offline and interrupted-network recovery.
- Run full accessibility and mobile performance scans.

### Phase C — Expand locales and service coverage

- Load verified Wispr locale support data.
- Add reviewed UI translation and tested TTS provider capability per language.
- Add new services only when registry, mock, test corpus, field sensitivity, and official URL verification are complete.

### Phase D — Controlled partner deployment

- Pilot with a CSC/panchayat partner, informed consent, data retention policy, support escalation, and safety incident response.
- Measure completion, time, unassisted use, trust, and outcomes against baseline.
- Do not enable real-site form automation merely because a page is technically fillable.

## 12. Definition of done

A release is done only when all are true:

- Main screen starts without `.env`, API keys, or a cloud account.
- `docker compose up --build` serves the real Bolo Sahayak screen on the documented port.
- `/healthz` returns healthy; `/v1/health` distinguishes configured, ready, loading, and failed providers.
- Wispr REST request/response matches the current official documentation; mocked contract tests pass; a live test is recorded separately when a real key is available.
- STT, language selection, TTS, and translation capabilities are represented separately and truthfully.
- Intent correction, adaptive pause, numeric validation, field readback, privacy mode, user-typed secrets, session wipe, and mock-only submission tests pass.
- Account/identity/authentication fields cannot be voice-captured, logged, or auto-filled.
- Production domains are read-only from the Bolo automation layer; submit action is impossible outside an explicit local mock origin.
- Registries validate; generated assets exist; all UI assets are served from the container.
- Unit/integration/browser tests, lint, dependency checks, accessibility scans, and repository secret scans pass or have a clearly documented, approved exception.
- README explains local setup, Docker setup, provider setup, tests, deployment, rollback, secrets, limitations, and troubleshooting.
- `.env.example` contains placeholders only; no live key appears in repository history.
- The GitHub repository is public and the pushed commit is the tested commit. The agent must verify this and must not claim publication if authentication/remote access is unavailable.
