/**
 * Verify the emitted files match what the unchanged FastAPI static routes serve.
 *
 * Fails the build if production HTML points at an unserved `/assets/*` bundle,
 * if the single JS/CSS entry files are missing, or if a backend-owned runtime
 * asset was removed from apps/web.
 */
import { existsSync, readFileSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const web = join(here, "..", "..", "apps", "web");

const required = [
  "index.html",
  "app.js",
  "styles.css",
  "audio.js",
  "audio-worklet.js",
  "stt-policy.js",
  "site-open.js",
  "sw.js",
  "manifest.webmanifest",
  join("icons", "icon-192.png"),
  join("icons", "icon-512.png"),
];

const missing = required.filter((file) => !existsSync(join(web, file)));
if (missing.length) {
  console.error(`build verification failed, missing: ${missing.join(", ")}`);
  process.exit(1);
}

const html = readFileSync(join(web, "index.html"), "utf8");
const problems = [];
if (!html.includes('src="/app.js"')) problems.push('index.html does not load /app.js');
if (!html.includes('href="/styles.css"')) problems.push('index.html does not load /styles.css');
if (/\/assets\/[^"']+\.(js|css)/.test(html)) problems.push("index.html references /assets/*");
if (!/<main[\s>]/.test(html)) problems.push("index.html has no crawlable <main> content");
if (!html.includes("Bolo Sahayak")) problems.push("index.html has no product title");

if (problems.length) {
  console.error(`build verification failed: ${problems.join("; ")}`);
  process.exit(1);
}

const size = (file) => `${Math.round(statSync(join(web, file)).size / 1024)} kB`;
console.log(
  `apps/web verified: app.js ${size("app.js")}, styles.css ${size("styles.css")}, ` +
    `index.html ${size("index.html")} (single entry, no /assets paths)`
);
