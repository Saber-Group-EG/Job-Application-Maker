// Error reporting (Sentry). Off unless VITE_SENTRY_DSN is set at build time.
// Sentry's code is loaded on demand only then, so it never adds to the first
// load. Reports carry the error, page and browser; Sentry's browser SDK
// doesn't send the user's identity or IP-derived data unless asked to.
type SentryModule = typeof import('@sentry/react');

const DSN = import.meta.env.VITE_SENTRY_DSN as string | undefined;
let sentry: Promise<SentryModule | null> | null = null;

export function initCrashReporting() {
  if (!DSN || import.meta.env.DEV || sentry) return;
  sentry = import('@sentry/react')
    .then((Sentry) => {
      Sentry.init({
        dsn: DSN,
        environment: (import.meta.env.VITE_SENTRY_ENVIRONMENT as string | undefined) || 'production',
        // Errors only; no performance tracing or session replay.
        tracesSampleRate: 0,
      });
      return Sentry;
    })
    .catch(() => null);
}

// For errors the app catches itself (e.g. the error boundary).
export function reportError(error: unknown) {
  sentry?.then((Sentry) => Sentry?.captureException(error)).catch(() => undefined);
}
