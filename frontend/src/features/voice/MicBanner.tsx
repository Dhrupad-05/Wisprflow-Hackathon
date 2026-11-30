import { useAssistant } from "../assistant/AssistantProvider";

/**
 * The single microphone message surface. One banner carries every reason, so
 * the status line and the banner never repeat the same sentence.
 */
export function MicBanner() {
  const { voice } = useAssistant();
  const visible = Boolean(voice.micNote.text);

  return (
    <div
      id="mic-error"
      className="mic-banner"
      role="alert"
      data-tone={voice.micNote.tone}
      hidden={!visible}
    >
      <span id="mic-error-text">{voice.micNote.text}</span>
      {visible ? (
        <button
          id="mic-error-dismiss"
          type="button"
          className="mic-banner__dismiss"
          aria-label="Dismiss message"
          onClick={voice.clearMicNote}
        >
          ×
        </button>
      ) : null}
    </div>
  );
}
