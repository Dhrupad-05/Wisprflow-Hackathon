import { useAssistant } from "../assistant/AssistantProvider";
import { DigitPad } from "./DigitPad";
import { QuickReplies } from "./QuickReplies";

export function AnswerTools({
  onDigit,
  onBackspace,
  onClear,
  onEditDigits,
}: {
  onDigit: (digit: string) => void;
  onBackspace: () => void;
  onClear: () => void;
  onEditDigits: () => void;
}) {
  const { state, copy } = useAssistant();
  const field = state.progress?.field;
  const editAvailable = Boolean(
    field &&
      (field.type === "digits" || field.type === "amount") &&
      !field.sensitive &&
      state.readback
  );

  return (
    <section className="answer-tools" aria-label="Answers">
      <p className="step-note" id="answer-hint" hidden={state.dialogState !== "NARROWING"}>
        {state.dialogState === "NARROWING" ? copy.bank_hint : ""}
      </p>
      <DigitPad onDigit={onDigit} onBackspace={onBackspace} onClear={onClear} />
      <QuickReplies onEditDigits={onEditDigits} editAvailable={editAvailable} />
    </section>
  );
}
