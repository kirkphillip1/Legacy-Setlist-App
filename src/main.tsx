import { createRoot } from "react-dom/client";
import App from "./App.tsx";
import { ThemeProvider } from "@/components/theme-provider";
import "./globals.css";
import * as Sentry from "@sentry/react";
import { getApiBaseUrl } from "@/lib/apiBase";

// Initialize Sentry only if DSN is provided
if (import.meta.env.VITE_SENTRY_DSN) {
  const apiHost = getApiBaseUrl().replace(/^https?:\/\//, "").split("/")[0];
  const tracePropagationTargets: (string | RegExp)[] = ["localhost"];
  if (apiHost) {
    tracePropagationTargets.push(apiHost, new RegExp(`^https?://${apiHost.replace(/\./g, "\\.")}`));
  }

  Sentry.init({
    dsn: import.meta.env.VITE_SENTRY_DSN,
    integrations: [
      Sentry.browserTracingIntegration(),
      Sentry.replayIntegration(),
    ],
    // Tracing
    tracesSampleRate: 1.0, 
    // Set 'tracePropagationTargets' to control for which URLs distributed tracing should be enabled
    tracePropagationTargets,
    // Session Replay
    replaysSessionSampleRate: 0.1, 
    replaysOnErrorSampleRate: 1.0, 
  });
}

createRoot(document.getElementById("root")!).render(
  <ThemeProvider defaultTheme="system" storageKey="bandmate-theme">
    <App />
  </ThemeProvider>
);