import { useAssistant } from "../assistant/AssistantProvider";
import { fill } from "../../utils/copy";

/** Four-step journey mirroring the server's `progress` payload. */
export function ProgressStepper() {
  const { state, copy } = useAssistant();
  const progress = state.progress;
  const step = progress?.step ?? 1;
  const total = progress?.total ?? 4;
  const names = [
    copy.step_service,
    copy.step_details,
    copy.step_confirm,
    copy.step_done,
  ].slice(0, total);

  const field = progress?.field;
  let note = fill(copy.step_note ?? "", { step, total });
  if (field && field.total && field.index) {
    note += ` · ${fill(copy.step_field ?? "", { index: field.index, total: field.total })}`;
  }

  return (
    <nav className="stepper-wrap" aria-label="Progress">
      <ol className="stepper" id="stepper">
        {names.map((name, index) => {
          const position = index + 1;
          const status =
            position < step ? "done" : position === step ? "current" : "upcoming";
          return (
            <li
              key={name}
              className={`step ${status}`.trim()}
              aria-current={position === step ? "step" : undefined}
            >
              <span className="step-dot" aria-hidden="true">
                {position < step ? "✓" : position}
              </span>
              <span className="step-name">{name}</span>
            </li>
          );
        })}
      </ol>
      <p className="step-note" id="step-note" aria-live="polite">
        {note}
      </p>
      <p className="step-note" id="lang-note" role="status">
        {state.langNote}
      </p>
    </nav>
  );
}
