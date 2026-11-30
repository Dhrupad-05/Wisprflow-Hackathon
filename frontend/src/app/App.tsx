import { AssistantProvider, useAssistant } from "../features/assistant/AssistantProvider";
import { AppHeader } from "../components/layout/AppHeader";
import { ConsentGate } from "../features/consent/ConsentGate";
import { AssistantPanel } from "../features/assistant/AssistantPanel";
import { PortalPreview } from "../features/portal/PortalPreview";
import { ReviewCard } from "../features/summary/ReviewCard";
import { ProgressStepper } from "../features/conversation/ProgressStepper";
import { PrivacyNotice } from "../features/privacy/PrivacyNotice";
import { InitialLoader } from "../features/loader/CrystalizedBallLoader";
import { useLoaderVisible } from "../hooks/useLoaderVisible";

function AppShell() {
  const { state, copy, localization } = useAssistant();
  // The loader waits for the first prompt pack, never for speech.
  const loading = useLoaderVisible(!localization.loading);

  return (
    <>
      {/*
        The loader is an overlay, not a replacement: the app shell (including
        the consent gate) is mounted from the first frame, so the document
        keeps the same DOM contract and nothing flashes in after it lifts.
      */}
      {loading ? <InitialLoader /> : null}

      <div
        className="shell"
        inert={loading || undefined}
        aria-hidden={loading || undefined}
      >
        {/* The target must exist in the current screen, or the link is a dead end. */}
        <a className="skip-link" href={state.phase === "consent" ? "#consent-gate" : "#app"}>
          {copy.skip_to_assistant}
        </a>
        <AppHeader />

        {state.phase === "consent" ? (
          <ConsentGate />
        ) : (
          <main className="app-shell" id="app" tabIndex={-1}>
            <ProgressStepper />
            <PrivacyNotice />
            <div className="layout">
              <AssistantPanel />
              <div className="portal-column">
                <PortalPreview />
                <ReviewCard />
              </div>
            </div>
            <p className="fine-print">{copy.secure_note}</p>
          </main>
        )}

        <footer className="site-footer">
          <p>{copy.consent_note}</p>
          <p className="site-footer__meta">Bolo Sahayak · demo build</p>
        </footer>
      </div>
    </>
  );
}

export default function App() {
  return (
    <AssistantProvider>
      <AppShell />
    </AssistantProvider>
  );
}
