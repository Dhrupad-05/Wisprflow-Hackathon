/**
 * Safe summary PDF.
 *
 * The card is drawn on a canvas (so Hindi and Bengali shape correctly through
 * the system fonts) and the JPEG is embedded in a minimal single-page PDF. The
 * file is a real PDF-1.4 document with an xref table — no printing dialog, no
 * external library.
 */

const PAGE_W = 595;
const PAGE_H = 842;
const SCALE = 2.1;
const MARGIN = 54;

const INK = "#472d30";
const BRAND = "#723d46";
const CORAL = "#e26d5c";
const SAGE = "#c9cba3";
const CREAM = "#ffe1a8";

export interface SummaryPdfRow {
  label: string;
  value: string;
}

export interface SummaryPdfInput {
  title: string;
  portal: string;
  service: string;
  progress: string;
  status: string;
  rows: SummaryPdfRow[];
  summary: string;
  privacy: string;
  generated: string;
  demoLabel: string;
  brandMark: string;
}

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const words = String(text).split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = "";
  for (const word of words) {
    const candidate = line ? `${line} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      line = candidate;
      continue;
    }
    if (line) lines.push(line);
    if (ctx.measureText(word).width > maxWidth) {
      let chunk = "";
      for (const character of word) {
        if (ctx.measureText(chunk + character).width > maxWidth) {
          lines.push(chunk);
          chunk = character;
        } else {
          chunk += character;
        }
      }
      line = chunk;
    } else {
      line = word;
    }
  }
  if (line) lines.push(line);
  return lines;
}

function encodeJpeg(dataUrl: string): Uint8Array {
  const base64 = dataUrl.split(",")[1] ?? "";
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }
  return bytes;
}

function assemblePdf(jpeg: Uint8Array, width: number, height: number): Blob {
  const parts: Uint8Array[] = [];
  const offsets: number[] = [0];
  let total = 0;
  const encoder = new TextEncoder();
  const add = (value: string | Uint8Array) => {
    const bytes = typeof value === "string" ? encoder.encode(value) : value;
    parts.push(bytes);
    total += bytes.length;
  };
  const start = (id: number) => {
    offsets[id] = total;
    add(`${id} 0 obj\n`);
  };

  add("%PDF-1.4\n");
  start(1);
  add("<< /Type /Catalog /Pages 2 0 R >>\nendobj\n");
  start(2);
  add("<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n");
  start(3);
  add(
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE_W} ${PAGE_H}] ` +
      `/Resources << /XObject << /Im0 5 0 R >> >> /Contents 4 0 R >>\nendobj\n`
  );
  const content = `q\n${PAGE_W} 0 0 ${PAGE_H} 0 0 cm\n/Im0 Do\nQ\n`;
  start(4);
  add(`<< /Length ${content.length} >>\nstream\n${content}endstream\nendobj\n`);
  start(5);
  add(
    `<< /Type /XObject /Subtype /Image /Width ${width} /Height ${height} ` +
      `/ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>\nstream\n`
  );
  add(jpeg);
  add("\nendstream\nendobj\n");

  const xref = total;
  const entries = [1, 2, 3, 4, 5]
    .map((id) => `${String(offsets[id]).padStart(10, "0")} 00000 n \n`)
    .join("");
  add(
    `xref\n0 6\n0000000000 65535 f \n${entries}` +
      `trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`
  );

  return new Blob(parts as BlobPart[], { type: "application/pdf" });
}

export function buildSummaryPdf(input: SummaryPdfInput): Promise<Blob> {
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(PAGE_W * SCALE);
  canvas.height = Math.round(PAGE_H * SCALE);
  const ctx = canvas.getContext("2d");
  if (!ctx) return Promise.reject(new Error("Canvas is unavailable"));

  const u = (points: number) => points * SCALE;
  const font = (weight: number, size: number) =>
    `${weight} ${u(size)}px "Nirmala UI", "Noto Sans Bengali", "Noto Sans Devanagari", "Segoe UI", system-ui, sans-serif`;

  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Brand block.
  ctx.fillStyle = BRAND;
  ctx.fillRect(u(MARGIN), u(MARGIN), u(38), u(38));
  ctx.fillStyle = "#ffffff";
  ctx.font = font(700, 17);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(input.brandMark, u(MARGIN) + u(19), u(MARGIN) + u(20));
  ctx.textAlign = "left";

  ctx.fillStyle = BRAND;
  ctx.font = font(700, 8);
  ctx.fillText("B O L O   S A H A Y A K", u(MARGIN) + u(50), u(MARGIN) + u(10));

  ctx.fillStyle = INK;
  ctx.font = font(700, 21);
  ctx.fillText(input.title, u(MARGIN) + u(50), u(MARGIN) + u(28));

  let y = MARGIN + 58;
  ctx.fillStyle = BRAND;
  ctx.font = font(500, 10);
  ctx.fillText(
    [input.portal, input.service].filter(Boolean).join("  ·  "),
    u(MARGIN),
    u(y)
  );

  // Demo stamp.
  ctx.fillStyle = CREAM;
  ctx.fillRect(u(PAGE_W - MARGIN - 54), u(MARGIN), u(54), u(20));
  ctx.fillStyle = INK;
  ctx.font = font(700, 8);
  ctx.textAlign = "center";
  ctx.fillText(input.demoLabel, u(PAGE_W - MARGIN - 27), u(MARGIN) + u(13));
  ctx.textAlign = "left";

  y += 18;
  ctx.fillStyle = SAGE;
  ctx.fillRect(u(MARGIN), u(y), u(PAGE_W - MARGIN * 2), u(1.4));

  // Line items.
  y += 22;
  ctx.fillStyle = BRAND;
  ctx.font = font(700, 8);
  ctx.fillText(input.progress.toUpperCase(), u(MARGIN), u(y));
  y += 6;
  ctx.fillStyle = SAGE;
  ctx.fillRect(u(MARGIN), u(y), u(PAGE_W - MARGIN * 2), u(0.8));

  ctx.font = font(500, 10.5);
  for (const row of input.rows) {
    y += 22;
    ctx.fillStyle = INK;
    ctx.fillText(row.label, u(MARGIN), u(y));
    ctx.fillStyle = BRAND;
    ctx.textAlign = "right";
    ctx.fillText(row.value, u(PAGE_W - MARGIN), u(y));
    ctx.textAlign = "left";
    ctx.fillStyle = SAGE;
    ctx.fillRect(u(MARGIN), u(y + 8), u(PAGE_W - MARGIN * 2), u(0.6));
  }

  // Total row.
  y += 26;
  ctx.fillStyle = INK;
  ctx.font = font(700, 11);
  ctx.fillText(input.status, u(MARGIN), u(y));

  // Masked summary.
  y += 26;
  ctx.fillStyle = SAGE;
  ctx.fillRect(u(MARGIN), u(y), u(PAGE_W - MARGIN * 2), u(1));
  y += 20;
  ctx.fillStyle = INK;
  ctx.font = font(500, 10.5);
  const summaryLines = wrapText(ctx, input.summary, u(PAGE_W - MARGIN * 2));
  for (const line of summaryLines.slice(0, 10)) {
    ctx.fillText(line, u(MARGIN), u(y));
    y += 15;
  }

  // Privacy note and footer.
  ctx.fillStyle = BRAND;
  ctx.font = font(400, 8.5);
  const privacyLines = wrapText(ctx, input.privacy, u(PAGE_W - MARGIN * 2));
  let footerY = PAGE_H - MARGIN - 26;
  for (const line of privacyLines.slice(0, 4)) {
    ctx.fillText(line, u(MARGIN), u(footerY));
    footerY += 11;
  }
  ctx.fillStyle = CORAL;
  ctx.fillRect(u(MARGIN), u(footerY + 4), u(18), u(2));
  ctx.fillStyle = BRAND;
  ctx.font = font(400, 8);
  ctx.fillText(input.generated, u(MARGIN) + u(24), u(footerY + 8));

  return Promise.resolve(
    assemblePdf(encodeJpeg(canvas.toDataURL("image/jpeg", 0.92)), canvas.width, canvas.height)
  );
}
