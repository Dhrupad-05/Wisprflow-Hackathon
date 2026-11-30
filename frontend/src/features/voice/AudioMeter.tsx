import { useEffect, useRef } from "react";
import { useAssistant } from "../assistant/AssistantProvider";

/**
 * Writes levels straight to the DOM: the meter updates at frame rate and must
 * not re-render the conversation around it.
 */
export function AudioMeter() {
  const { voice } = useAssistant();
  const meterRef = useRef<HTMLDivElement>(null);
  const barRef = useRef<HTMLDivElement>(null);
  const subscribe = voice.subscribeLevel;

  useEffect(
    () =>
      subscribe((level) => {
        const percent = Math.max(0, Math.min(100, Math.round(level * 320)));
        if (barRef.current) barRef.current.style.width = `${percent}%`;
        if (meterRef.current) {
          meterRef.current.setAttribute("aria-valuenow", String(percent));
          meterRef.current.dataset.active = percent > 3 ? "true" : "false";
        }
      }),
    [subscribe]
  );

  return (
    <div
      className="meter"
      id="meter"
      ref={meterRef}
      role="meter"
      aria-label="Microphone level"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={0}
    >
      <div className="meter__bar" id="level-bar" ref={barRef} />
    </div>
  );
}
