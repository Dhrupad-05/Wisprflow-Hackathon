import { stateLabel } from "../../utils/mask";

/**
 * Two status surfaces that stay in step:
 * `#status` is the polite live region carrying the raw dialog state the
 * existing browser tests and the extension rely on, and the visible line
 * translates it for people.
 */
export function StatusMessage({ status, error }: { status: string; error: string | null }) {
  const visible = error ?? stateLabel(status);
  return (
    <>
      <p id="status" className="sr-only" aria-live="polite" aria-atomic="true">
        {status}
      </p>
      <p className="status-line" data-tone={error ? "error" : "info"} aria-hidden="true">
        {visible}
      </p>
    </>
  );
}
