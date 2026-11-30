import type { HelperSheet, SessionLog } from "../types/api";
import type { Copy } from "./copy";
import { escapeHtml } from "./mask";

const PRINT_CSS = `
  :root { color-scheme: light; }
  body { margin: 24mm 18mm; color: #472d30; background: #ffffff;
    font-family: "Segoe UI", system-ui, "Noto Sans Bengali", "Noto Sans Devanagari", "Nirmala UI", sans-serif;
    font-size: 17px; line-height: 1.6; }
  h1 { font-size: 26px; margin: 0 0 4px; letter-spacing: -0.01em; }
  .sub { color: #723d46; margin: 0 0 20px; font-size: 14px; }
  ol { padding-left: 22px; margin: 0 0 18px; }
  li { margin: 10px 0; }
  .muted { color: #723d46; font-size: 14px; }
  .tag { font-size: 12px; letter-spacing: .08em; text-transform: uppercase; color: #723d46; }
  code { font-size: 15px; background: #ffe1a8; padding: 2px 6px; border-radius: 4px; }
  .rule { height: 2px; background: #c9cba3; margin: 18px 0; }
  @media print { body { margin: 14mm; } }
`;

function openDocument(title: string, body: string): Window | null {
  const popup = window.open("", "_blank");
  if (!popup) return null;
  popup.document.write(
    `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${escapeHtml(
      title
    )}</title><style>${PRINT_CSS}</style></head><body>${body}</body></html>`
  );
  popup.document.close();
  popup.focus();
  popup.print();
  return popup;
}

/** Large-print checklist for a helper. Never contains values or secrets. */
export function printHelperSheet(sheet: HelperSheet, copy: Copy): boolean {
  const steps = (sheet.steps ?? [])
    .map((step) => {
      const note = step.sensitive
        ? ` <span class="muted">${escapeHtml(copy.helper_sensitive ?? "")}</span>`
        : "";
      return `<li>${step.filled ? "☑" : "☐"} <strong>${escapeHtml(step.label)}</strong>${note}</li>`;
    })
    .join("");
  const address = `${window.location.origin}${sheet.url || "/"}`;
  const title = copy.helper_title ?? "Helper sheet";
  return Boolean(
    openDocument(
      title,
      `<p class="tag">Bolo Sahayak</p>` +
        `<h1>${escapeHtml(title)}</h1>` +
        (sheet.title ? `<p class="sub">${escapeHtml(sheet.title)}</p>` : "") +
        `<ol>${steps}</ol>` +
        `<div class="rule"></div>` +
        `<p class="muted">${escapeHtml(copy.helper_url ?? "")} <code>${escapeHtml(address)}</code></p>` +
        `<p class="muted">${escapeHtml(copy.helper_note ?? "")}</p>`
    )
  );
}

/** Masked activity log: states and masked prompts only, no transcripts. */
export function printMaskedLog(log: SessionLog, copy: Copy): boolean {
  const items = (log.events ?? [])
    .map(
      (event) =>
        `<li><strong>${escapeHtml(String(event.state).replaceAll("_", " "))}</strong><br>` +
        `<span class="muted">${escapeHtml(event.prompt || "Recorded interaction")}</span></li>`
    )
    .join("");
  return Boolean(
    openDocument(
      `${copy.brand_name ?? "Bolo Sahayak"} · ${copy.print ?? "Masked log"}`,
      `<p class="tag">Bolo Sahayak</p>` +
        `<h1>${escapeHtml(copy.print ?? "Masked log")}</h1>` +
        `<p class="muted">${escapeHtml(copy.review_privacy ?? "")}</p>` +
        `<ol>${items || "<li>—</li>"}</ol>`
    )
  );
}
