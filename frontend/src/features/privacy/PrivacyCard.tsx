import { useAssistant } from "../assistant/AssistantProvider";

/** Shown when the server asks whether anyone is nearby before a sensitive field. */
export function PrivacyCard() {
  const { state, copy } = useAssistant();
  if (!state.privacyPending) return null;

  return (
    <div className="privacy-card" id="privacy-card">
      <strong id="privacy-text">{copy.nearby}</strong>
      <div className="chips" id="privacy-chips">
        <p>{copy.private_hint}</p>
      </div>
    </div>
  );
}
