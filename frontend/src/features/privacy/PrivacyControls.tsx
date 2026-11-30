import { useAssistant } from "../assistant/AssistantProvider";
import { Toggle } from "../../components/ui/Toggle";

export function PrivacyControls() {
  const { state, copy, actions } = useAssistant();

  return (
    <div className="privacy-controls">
      <Toggle id="private" checked={state.privateMode} onChange={actions.setPrivateMode}>
        <span id="private-label">{copy.private}</span>
      </Toggle>
      <Toggle id="slow" checked={state.slow} onChange={actions.setSlow}>
        <span id="slow-label">{copy.slow}</span>
      </Toggle>
      <Toggle id="barge-in" checked={state.bargeIn} onChange={actions.setBargeIn}>
        <span id="barge-label">{copy.barge}</span>
      </Toggle>
    </div>
  );
}
