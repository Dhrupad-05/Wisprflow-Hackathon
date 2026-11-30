import { useAssistant } from "../assistant/AssistantProvider";

const DIGITS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "0"];

/**
 * Registry-driven: the pad appears only while the server reports a
 * non-sensitive digits/amount field, never for an account number or OTP.
 */
export function DigitPad({
  onDigit,
  onBackspace,
  onClear,
}: {
  onDigit: (digit: string) => void;
  onBackspace: () => void;
  onClear: () => void;
}) {
  const { state, copy } = useAssistant();
  const field = state.progress?.field;
  const visible = Boolean(
    state.dialogState === "FORM_FILLING" &&
      field &&
      (field.type === "digits" || field.type === "amount") &&
      !field.sensitive
  );

  return (
    <div
      className="digit-pad"
      id="digit-pad"
      aria-label="Digit keypad"
      aria-busy={state.processing || undefined}
      hidden={!visible}
    >
      <p className="digit-pad__hint">{copy.digit_hint}</p>
      {DIGITS.map((digit) => (
        <button
          key={digit}
          type="button"
          className="digit"
          data-digit={digit}
          disabled={state.processing}
          onClick={() => onDigit(digit)}
        >
          {digit}
        </button>
      ))}
      <button
        type="button"
        className="digit digit--backspace"
        aria-label={copy.backspace}
        disabled={state.processing}
        onClick={onBackspace}
      >
        ⌫
      </button>
      <button
        type="button"
        className="digit digit-clear"
        disabled={state.processing}
        onClick={onClear}
      >
        {copy.clear_field}
      </button>
    </div>
  );
}
