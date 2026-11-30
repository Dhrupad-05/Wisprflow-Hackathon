import { useAssistant } from "../assistant/AssistantProvider";

/** Editable while listening: a corrected transcript wins over the audio. */
export function LiveTranscript() {
  const { copy, voice } = useAssistant();

  return (
    <div className="live" id="live-wrap" hidden={!voice.liveVisible}>
      <label className="live__label" id="live-label" htmlFor="live">
        {copy.live_label}
      </label>
      <textarea
        id="live"
        className="live-input"
        rows={2}
        spellCheck={false}
        autoComplete="off"
        value={voice.liveText}
        placeholder={copy.live_placeholder}
        onChange={(event) => voice.setLiveText(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Enter" && !event.shiftKey) {
            event.preventDefault();
            voice.submitLive();
          }
        }}
      />
      <p className="live__hint" id="live-hint">
        {copy.live_hint}
      </p>
    </div>
  );
}
