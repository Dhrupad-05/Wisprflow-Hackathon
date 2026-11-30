import { fileURLToPath, URL } from "node:url";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

/**
 * Bolo Sahayak frontend build.
 *
 * The FastAPI app in services/api serves a fixed set of static paths
 * (`/`, `/app.js`, `/styles.css`, `/audio.js`, …) and nothing else. The build
 * therefore emits exactly one JS file (`apps/web/app.js`), one CSS file
 * (`apps/web/styles.css`) and `apps/web/index.html`, never hashed `/assets/*`
 * bundles, and never empties the directory (audio worklet, locales, service
 * worker, manifest and icons are owned by the backend and live beside it).
 *
 * Runtime voice modules stay at their served paths and are loaded as native
 * ES modules, so they are declared external and never bundled.
 */
const backend = process.env.BOLO_BACKEND ?? "http://127.0.0.1:8000";

const RUNTIME_MODULES = [
  "/audio.js",
  "/audio-worklet.js",
  "/stt-policy.js",
  "/site-open.js",
  "/packages/voice/vad.js",
  "/packages/voice/endpointing.js",
  "/packages/voice/bargein.js",
];

/** Existing backend routes and files. Everything else belongs to Vite. */
const PROXY_PATHS = [
  "/healthz",
  "/v1",
  "/i18n",
  "/mock",
  "/manifest.webmanifest",
  "/sw.js",
  "/icons",
  ...RUNTIME_MODULES,
];

export default defineConfig({
  plugins: [react()],
  base: "/",
  server: {
    host: "127.0.0.1",
    port: 5173,
    proxy: Object.fromEntries(
      PROXY_PATHS.map((path) => [path, { target: backend, changeOrigin: false }])
    ),
  },
  build: {
    outDir: fileURLToPath(new URL("../apps/web", import.meta.url)),
    emptyOutDir: false,
    cssCodeSplit: false,
    assetsInlineLimit: Number.MAX_SAFE_INTEGER,
    sourcemap: false,
    reportCompressedSize: true,
    rollupOptions: {
      external: RUNTIME_MODULES,
      output: {
        // A second chunk would land on an unserved path; keep one entry file.
        inlineDynamicImports: false,
        entryFileNames: "app.js",
        chunkFileNames: "app.js",
        assetFileNames: (asset) =>
          (asset.names ?? []).some((name) => name.endsWith(".css"))
            ? "styles.css"
            : "unused/[name][extname]",
      },
    },
  },
});
