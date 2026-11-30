import { useState } from "react";
import { useAssistant } from "../assistant/AssistantProvider";
import { Button } from "../../components/ui/Button";
import { printHelperSheet, printMaskedLog } from "../../utils/print";

export function ActionsBar() {
  const { state, copy, actions } = useAssistant();
  const [busy, setBusy] = useState(false);

  const helper = async () => {
    setBusy(true);
    try {
      const sheet = await actions.fetchHelper();
      if (sheet) printHelperSheet(sheet, copy);
    } finally {
      setBusy(false);
    }
  };

  const printLog = async () => {
    const log = await actions.fetchLog();
    if (log) printMaskedLog(log, copy);
  };

  return (
    <div className="actions">
      {state.lastText ? (
        <Button id="retry" small onClick={actions.retry}>
          {copy.retry}
        </Button>
      ) : null}
      <Button id="helper" small onClick={() => void helper()} disabled={busy}>
        {copy.helper_print}
      </Button>
      <Button id="wipe" small onClick={() => void actions.wipe()}>
        {copy.forget}
      </Button>
      <Button id="print" small onClick={() => void printLog()}>
        {copy.print}
      </Button>
    </div>
  );
}
