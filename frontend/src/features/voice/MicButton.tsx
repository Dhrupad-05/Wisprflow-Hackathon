import { useAssistant } from "../assistant/AssistantProvider";

/**
 * The primary interaction. State is carried by a ring colour plus the label,
 * never by colour alone, and the label is inside the button so screen readers
 * announce the change.
 */
export function MicButton() {
  const { copy, voice } = useAssistant();
  const labels: Record<string, string> = {
    idle: copy.mic_tap,
    listening: copy.mic_listening,
    thinking: copy.mic_thinking,
    error: copy.mic_blocked,
    unavailable: copy.mic_unavailable,
  };

  return (
    <button
      id="mic"
      type="button"
      className={`mic mic-${voice.micState}`}
      data-state={voice.micState}
      aria-label="Start voice input"
      aria-pressed={voice.micState === "listening"}
      onClick={() => void voice.startMicrophone()}
    >
      <span className="mic__ring" aria-hidden="true" />
      <svg className="mic__icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
        <path
          d="M12 3.5a3 3 0 0 1 3 3v5a3 3 0 0 1-6 0v-5a3 3 0 0 1 3-3Z"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.6"
        />
        <path
          d="M6.5 11a5.5 5.5 0 0 0 11 0M12 16.5V20m-3 0h6"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinecap="round"
        />
      </svg>
      <span id="mic-label" className="mic__label">
        {labels[voice.micState] ?? labels.idle}
      </span>
    </button>
  );
}
