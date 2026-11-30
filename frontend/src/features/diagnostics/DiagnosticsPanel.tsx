import { useEffect, useState } from "react";
import { useAssistant } from "../assistant/AssistantProvider";
import { Button } from "../../components/ui/Button";

/** Operator-only panel: browser, device, level, engines and the last STT run. */
export function DiagnosticsPanel() {
  const { copy, voice } = useAssistant();
  const [open, setOpen] = useState(false);
  const [rows, setRows] = useState<Array<[string, string]>>([]);
  const [copied, setCopied] = useState(false);
  const readDiagnostics = voice.diagnostics;

  useEffect(() => {
    if (!open) return undefined;
    const update = () => setRows(readDiagnostics());
    update();
    const timer = window.setInterval(update, 1000);
    return () => window.clearInterval(timer);
  }, [open, readDiagnostics]);

  const copyAll = async () => {
    try {
      await navigator.clipboard.writeText(rows.map(([label, value]) => `${label}: ${value}`).join("\n"));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      // Clipboard can be blocked; the list itself is selectable.
    }
  };

  return (
    <details
      className="diag"
      id="voice-diag"
      onToggle={(event) => setOpen(event.currentTarget.open)}
    >
      <summary id="diag-title">{copy.diag_title}</summary>
      <dl className="diag__list" id="diag-list">
        {rows.flatMap(([label, value]) => [
          <dt key={`t-${label}`}>{label}</dt>,
          <dd key={`d-${label}`}>{value}</dd>,
        ])}
      </dl>
      <Button small id="diag-copy" onClick={() => void copyAll()}>
        {copied ? copy.diag_copied : copy.diag_copy}
      </Button>
    </details>
  );
}
