import * as Sentry from "@sentry/nextjs";
import { setMonitor } from "@/lib/monitoring/monitor";

Sentry.init({
  // Development and test runs would fill the live project and use up its quota.
  enabled: process.env.NODE_ENV === "production",
  dsn: "https://efb9926f9cb083a49673e5d2c9dfd59e@o4511821964509184.ingest.us.sentry.io/4511821967130624",

  // Page timings only. Errors are always sent.
  tracesSampleRate: 0.1,
  enableLogs: true,
});

// Everything else reports through lib/monitoring/monitor.ts, so only this file loads the SDK.
setMonitor({
  captureException: (error) => Sentry.captureException(error),
  captureMessage: (message, options) => Sentry.captureMessage(message, options),
  addBreadcrumb: (crumb) => Sentry.addBreadcrumb(crumb),
});

export const onRouterTransitionStart = Sentry.captureRouterTransitionStart;
