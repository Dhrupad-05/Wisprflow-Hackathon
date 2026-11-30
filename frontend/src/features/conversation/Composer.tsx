import { useAssistant } from "../assistant/AssistantProvider";
import { Button } from "../../components/ui/Button";

export function Composer({
  value,
  onChange,
  inputRef,
}: {
  value: string;
  onChange: (value: string) => void;
  inputRef: React.RefObject<HTMLInputElement | null>;
}) {
  const { state, copy, actions } = useAssistant();

  return (
    <form
      className="composer"
      id="turn-form"
      onSubmit={(event) => {
        event.preventDefault();
        const text = value.trim();
        if (!text || state.processing) return;
        onChange("");
        void actions.send(text, "typed");
      }}
    >
      <label className="sr-only" htmlFor="text">
        Your response
      </label>
      <input
        id="text"
        ref={inputRef}
        className="composer__input"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        autoComplete="off"
        placeholder="Type your answer"
        disabled={state.processing}
      />
      <Button
        id="send"
        type="submit"
        variant="primary"
        disabled={state.processing || !value.trim()}
      >
        {copy.send}
      </Button>
    </form>
  );
}
