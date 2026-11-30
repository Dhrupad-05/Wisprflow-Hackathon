# Bolo Sahayak browser helper

The extension is an MV3 demo helper for the registry allow-list. Field writing is a **positive** allow-list: only `localhost` and `127.0.0.1` mock portals. It refuses OTP, PIN, password, CVV, Aadhaar, passcode, account numbers, card/PAN/UPI names, password-type, one-time-code, and `data-sensitive` fields by inspecting the DOM itself.

Official allow-listed domains are **guide-only**. On those pages the bubble still opens, reads and highlights the next control, but `FILL_FIELD` returns `fill-not-mock-origin` and `SUBMIT` returns `submit-not-mock-origin`. A page cannot widen the allow-list: `OPEN_SITE` is accepted only for registry hosts (or the local app's own `/mock` origin).

## Install locally

1. Run `python tools/build_extension.py`.
2. Open Chromium extensions and enable Developer mode.
3. Choose **Load unpacked** and select `apps/extension`.
4. Open the Bolo Sahayak app or a local mock portal, then open the extension side panel.

The assistant-to-extension relay uses `window.postMessage` with `source: "bolo-sahayak"`; content scripts validate the page origin and return only operation status. They never read sensitive values.

Approved destinations are tracked per session and per tab. The helper requests an optional host permission for the approved origin, reinjects itself after full or SPA navigation, and never treats page content as an allow-list instruction. The bubble and Alt+R/context-menu action can read selected or visible text aloud; OTP, PIN, password, CVV, Aadhaar and long digit strings are skipped.
