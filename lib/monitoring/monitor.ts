"use client";

export type MonitorLevel = "info" | "warning" | "error";

export interface Monitor {
  captureException(error: unknown): void;
  captureMessage(
    message: string,
    options: { level: MonitorLevel; extra: Record<string, unknown> },
  ): void;
  addBreadcrumb(crumb: {
    category: string;
    level: MonitorLevel;
    message: string;
    data: Record<string, unknown>;
  }): void;
}

let monitor: Monitor | null = null;

/** Reports from before the monitor loaded, held as calls. Capped; the oldest go first. */
const pending: ((target: Monitor) => void)[] = [];
const PENDING_LIMIT = 8;

export function setMonitor(next: Monitor): void {
  monitor = next;
  for (const replay of pending.splice(0, pending.length)) replay(next);
}

function send(call: (target: Monitor) => void): void {
  if (monitor) {
    call(monitor);
    return;
  }
  pending.push(call);
  if (pending.length > PENDING_LIMIT) pending.shift();
}

export function reportFatalError(error: unknown): void {
  send((target) => target.captureException(error));
}

export function reportMessage(
  message: string,
  options: { level: MonitorLevel; extra: Record<string, unknown> },
): void {
  send((target) => target.captureMessage(message, options));
}

export function addTrail(crumb: {
  category: string;
  level: MonitorLevel;
  message: string;
  data: Record<string, unknown>;
}): void {
  send((target) => target.addBreadcrumb(crumb));
}
