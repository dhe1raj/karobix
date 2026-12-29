import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import "./index.css";
import App from "./App";
import { IS_MARKETING_SITE, IS_PUBLIC_DEMO_SITE } from "./config";
import { AuthProvider } from "./lib/auth";
import { ToastProvider } from "./lib/toast";
import { initAnalytics } from "./marketing/analytics";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <BrowserRouter>
      <ToastProvider>
        {IS_MARKETING_SITE || IS_PUBLIC_DEMO_SITE ? (
          <App />
        ) : (
          <AuthProvider>
            <App />
          </AuthProvider>
        )}
      </ToastProvider>
    </BrowserRouter>
  </StrictMode>,
);

// GA4 and click tracking are optional on the static marketing site and only activate when a measurement ID is configured.
if (IS_MARKETING_SITE) initAnalytics();

// The service worker caches the app shell so KAROBIX Go opens without a network connection.
// It is intentionally disabled on the static marketing website.
if (import.meta.env.PROD && !IS_MARKETING_SITE && !IS_PUBLIC_DEMO_SITE && "serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("/sw.js").catch(() => {});
  });
}
