import { useEffect, useRef, useState } from "react";
import { useAssistant } from "./AssistantProvider";
import { Button } from "../../components/ui/Button";
import { AnswerTools } from "../conversation/AnswerTools";
import { Composer } from "../conversation/Composer";
import { ConversationView } from "../conversation/ConversationView";
import { LiveTranscript } from "../conversation/LiveTranscript";
import { DiagnosticsPanel } from "../diagnostics/DiagnosticsPanel";
import { ActionsBar } from "../privacy/ActionsBar";
import { PrivacyCard } from "../privacy/PrivacyCard";
import { PrivacyControls } from "../privacy/PrivacyControls";
import { VoiceHero } from "../voice/VoiceHero";

export function AssistantPanel() {
  const { state, copy, actions } = useAssistant();
  const [draft, setDraft] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const focusComposer = () => inputRef.current?.focus();

  useEffect(() => {
    if (state.phase === "session" && !state.processing) focusComposer();
  }, [state.phase, state.processing]);

  const appendDigit = (digit: string) => {
    setDraft((current) => `${current}${digit}`.slice(0, 24));
    focusComposer();
  };

  const backspace = () => {
    setDraft((current) => current.slice(0, -1));
    focusComposer();
  };

  const clearDraft = () => {
    setDraft("");
    focusComposer();
  };

  const editDigits = () => {
    const digits = String(state.readback ?? "").replace(/[^0-9]/g, "");
    if (digits) setDraft(digits);
    actions.setStatus(copy.fix_hint);
    focusComposer();
  };

  return (
    <section className="card assistant" aria-label="Assistant">
      <PrivacyCard />
      <PrivacyControls />

      <VoiceHero />

      <ConversationView />
      <LiveTranscript />
      <AnswerTools
        onDigit={appendDigit}
        onBackspace={backspace}
        onClear={clearDraft}
        onEditDigits={editDigits}
      />

      <Composer value={draft} onChange={setDraft} inputRef={inputRef} />

      {state.openSite ? (
        <Button
          id="open-site"
          variant="primary"
          block
          className="open-site"
          onClick={() => window.open(state.openSite?.url, "_blank", "noopener")}
        >
          {`Open ${state.openSite.title}`}
        </Button>
      ) : null}

      <ActionsBar />

      <button
        id="sensitive-done"
        type="button"
        className="done-button"
        hidden={!state.sensitiveDone}
        onClick={actions.acknowledgeSensitive}
      >
        {copy.done}
      </button>

      <DiagnosticsPanel />
    </section>
  );
}
