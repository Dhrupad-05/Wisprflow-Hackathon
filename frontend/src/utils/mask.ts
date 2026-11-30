/** Privacy helpers. Private mode hides digits; nothing else is transformed. */

export function maskDigits(text: string, privateMode: boolean): string {
  if (!privateMode) return text;
  return String(text).replace(/[0-9]/g, "•");
}

export function escapeHtml(value: string): string {
  return String(value).replace(
    /[&<>"']/g,
    (character) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character] ??
      character
  );
}

/** Human labels for the raw dialog states the server returns. */
export function stateLabel(state: string): string {
  const labels: Record<string, string> = {
    IDLE: "Ready",
    ROUTING: "Finding the right form",
    NARROWING: "Choosing a bank",
    PORTAL_OPEN: "Demo form open",
    FORM_FILLING: "Filling the form",
    CONFIRMING_FIELD: "Checking one answer",
    CONFIRMING_INTENT: "Confirming the task",
    CONFIRMING: "Ready for your yes",
    SUBMITTED: "Demo submitted",
    CANCELLED: "Stopped",
  };
  return labels[state] ?? state;
}
