import { useAssistant } from "../assistant/AssistantProvider";

/**
 * Tap targets derived from the server payload: bank options while narrowing,
 * Yes/No while confirming, and the four safe commands otherwise.
 */
export function QuickReplies({
  onEditDigits,
  editAvailable,
}: {
  onEditDigits: () => void;
  editAvailable: boolean;
}) {
  const { state, copy, actions } = useAssistant();
  const confirming =
    state.dialogState === "CONFIRMING" || state.dialogState === "CONFIRMING_FIELD";
  const narrowing = state.dialogState === "NARROWING";

  const tap = (command: string) => {
    if (command === "yes" && state.privacyPending) actions.setPrivateMode(true);
    void actions.send(command, "tap");
  };

  return (
    <div
      className={`chips${confirming ? " choices" : ""}${narrowing ? " banks" : ""}`}
      id="quick-replies"
      aria-busy={state.processing || undefined}
    >
      {confirming ? (
        <>
          <button
            type="button"
            className="choice choice-yes"
            data-command="yes"
            disabled={state.processing}
            onClick={() => tap("yes")}
          >
            <span>{copy.yes}</span>
            <small>{copy.yes_hint}</small>
          </button>
          <button
            type="button"
            className="choice choice-no"
            data-command="no"
            disabled={state.processing}
            onClick={() => tap("no")}
          >
            <span>{copy.no}</span>
            <small>{copy.no_hint}</small>
          </button>
          {editAvailable ? (
            <button
              type="button"
              className="chip"
              data-command="edit"
              disabled={state.processing}
              onClick={onEditDigits}
            >
              {copy.fix_digits}
            </button>
          ) : null}
          <button
            type="button"
            className="chip"
            data-command="cancel"
            disabled={state.processing}
            onClick={() => tap("cancel")}
          >
            {copy.cancel}
          </button>
        </>
      ) : narrowing ? (
        <>
          {state.choices.map((choice) => (
            <button
              key={choice.id}
              type="button"
              className="chip"
              data-command={choice.label}
              disabled={state.processing}
              onClick={() => tap(choice.label)}
            >
              {choice.label}
            </button>
          ))}
          <button
            type="button"
            className="chip"
            data-command="any"
            disabled={state.processing}
            onClick={() => tap("any")}
          >
            {copy.any}
          </button>
          <button
            type="button"
            className="chip"
            data-command="cancel"
            disabled={state.processing}
            onClick={() => tap("cancel")}
          >
            {copy.cancel}
          </button>
        </>
      ) : (
        <>
          {[
            ["yes", copy.yes],
            ["no", copy.no],
            ["any", copy.any],
            ["cancel", copy.cancel],
          ].map(([command, label]) => (
            <button
              key={command}
              type="button"
              className="chip"
              data-command={command}
              disabled={state.processing}
              onClick={() => tap(command)}
            >
              {label}
            </button>
          ))}
        </>
      )}
    </div>
  );
}
