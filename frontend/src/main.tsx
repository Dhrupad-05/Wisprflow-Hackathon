import { createRoot } from "react-dom/client";
import App from "./app/App";
import "./styles/global.css";

const container = document.getElementById("root");
if (container) {
  createRoot(container).render(<App />);
}

// The service worker is a production concern: in dev the backend owns /sw.js.
if (import.meta.env.PROD && "serviceWorker" in navigator && window.isSecureContext) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("/sw.js").catch(() => undefined);
  });
}
