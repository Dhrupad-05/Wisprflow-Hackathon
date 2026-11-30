#!/usr/bin/env bash
# Dev-proxy check: start Vite on 5173, prove the backend paths are forwarded,
# then stop only the process this script started.
set -u
cd "$(dirname "$0")/../frontend" || exit 1
LOG="$TEMP/bolo-dev.log"
npm run dev -- --host 127.0.0.1 --port 5173 --strictPort >"$LOG" 2>&1 &
PID=$!
echo "vite pid=$PID"

ready=0
for _ in $(seq 1 60); do
  if curl -fsS -o /dev/null http://127.0.0.1:5173/; then ready=1; break; fi
  sleep 0.5
done
echo "ready=$ready"
if [ "$ready" != "1" ]; then tail -30 "$LOG"; kill "$PID" 2>/dev/null; exit 1; fi

echo "--- /healthz"; curl -s -o /dev/null -w '%{http_code}\n' http://127.0.0.1:5173/healthz
echo "--- /v1/health"; curl -s http://127.0.0.1:5173/v1/health | head -c 160; echo
echo "--- /v1/locales"; curl -s -o /dev/null -w '%{http_code}\n' http://127.0.0.1:5173/v1/locales
echo "--- /i18n/en.json"; curl -s http://127.0.0.1:5173/i18n/en.json | head -c 80; echo
echo "--- /packages/voice/vad.js"; curl -s -o /dev/null -w '%{http_code}\n' http://127.0.0.1:5173/packages/voice/vad.js
echo "--- /manifest.webmanifest"; curl -s -o /dev/null -w '%{http_code}\n' http://127.0.0.1:5173/manifest.webmanifest
echo "--- /mock/sbi/deposit"; curl -s -o /dev/null -w '%{http_code}\n' http://127.0.0.1:5173/mock/sbi/deposit
echo "--- /index.html title"; curl -s http://127.0.0.1:5173/ | grep -o '<title>[^<]*' | head -1

kill "$PID" 2>/dev/null
sleep 1
if curl -fsS -o /dev/null --max-time 2 http://127.0.0.1:5173/ 2>/dev/null; then
  echo "still listening; killing tree"
  taskkill //F //T //PID "$PID" >/dev/null 2>&1
fi
echo "done"
