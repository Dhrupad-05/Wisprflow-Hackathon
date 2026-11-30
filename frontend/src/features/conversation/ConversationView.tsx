import { useAssistant } from "../assistant/AssistantProvider";
import { maskDigits } from "../../utils/mask";

export function ConversationView() {
  const { state, copy, voice } = useAssistant();

  return (
    <section className="conversation" aria-label="Conversation">
      <div className="bubble bubble--assistant">
        <span className="bubble__avatar" aria-hidden="true">
          {copy.brand_mark}
        </span>
        <div className="bubble__body">
          <span className="bubble__label" id="assistant-label">
            {copy.assistant}
          </span>
          <strong className="bubble__text" id="prompt" aria-live="polite">
            {state.prompt}
          </strong>
        </div>
      </div>

      <div className="bubble bubble--user">
        <div className="bubble__body">
          <span className="bubble__label" id="heard-label">
            {copy.heard}
          </span>
          <strong className="bubble__text" id="heard">
            {state.heard || "—"}
          </strong>
        </div>
      </div>

      {state.summaryVisible && state.summary ? (
        <div className="summary-block" id="summary">
          {maskDigits(state.summary, state.privateMode)}
        </div>
      ) : null}

      {voice.voiceNote ? (
        <div className="voice-note" id="voice-note">
          {voice.voiceNote}
        </div>
      ) : null}
    </section>
  );
}
