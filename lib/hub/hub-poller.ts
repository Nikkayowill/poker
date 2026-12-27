"use client";

import { HUB_SECTIONS, type HubPayload, type HubSection } from "./types";

const TICK_MS = 15_000;

const CADENCE_MS: Record<HubSection, number> = {
  notifications: 60_000,
  missions: 60_000,
  achievements: 60_000,
  invites: 15_000,
  headsUp: 15_000,
};

type Listener = (payload: HubPayload) => void;

interface Subscription {
  sections: HubSection[];
  listener: Listener;
}

const subscriptions = new Set<Subscription>();
const lastAttemptedAt = new Map<HubSection, number>();
let timer: number | null = null;
let inFlight: { sections: HubSection[]; done: Promise<void> } | null = null;

function subscribedSections(): HubSection[] {
  const live = new Set<HubSection>();
  for (const sub of subscriptions) for (const section of sub.sections) live.add(section);
  return HUB_SECTIONS.filter((section) => live.has(section));
}

function dueSections(now: number): HubSection[] {
  return subscribedSections().filter((section) => {
    const last = lastAttemptedAt.get(section);
    return last === undefined || now - last >= CADENCE_MS[section];
  });
}

function fetchSections(sections: HubSection[], { join = true }: { join?: boolean } = {}): Promise<void> {
  if (sections.length === 0) return Promise.resolve();
  const pending = inFlight;
  if (join && pending && sections.every((section) => pending.sections.includes(section))) {
    return pending.done;
  }

  const entry: { sections: HubSection[]; done: Promise<void> } = {
    sections,
    done: Promise.resolve(),
  };

  const run = async () => {
    if (pending) await pending.done;

    const now = Date.now();
    for (const section of sections) lastAttemptedAt.set(section, now);

    try {
      const query = new URLSearchParams({ include: sections.join(",") });
      const response = await fetch(`/api/hub?${query}`, { cache: "no-store" });
      if (!response.ok) return;
      const payload = (await response.json()) as HubPayload;

      for (const sub of [...subscriptions]) {
        if (!subscriptions.has(sub)) continue;
        // Handed only what it asked for, so a consumer cannot accidentally
        // start depending on a section another component happens to keep warm.
        const slice: HubPayload = {};
        let touched = false;
        for (const section of sub.sections) {
          if (!sections.includes(section)) continue;
          Object.assign(slice, { [section]: payload[section] });
          touched = true;
        }
        if (touched) sub.listener(slice);
      }
    } catch {
    } finally {
      if (inFlight === entry) inFlight = null;
    }
  };

  entry.done = run();
  inFlight = entry;
  return entry.done;
}

function tick() {
  if (document.hidden) return;
  void fetchSections(dueSections(Date.now()));
}

function onVisibility() {
  if (document.hidden) return;
  // Only what has actually gone stale while the tab was away, so flicking
  // between tabs costs nothing.
  void fetchSections(dueSections(Date.now()));
}

function start() {
  if (timer !== null) return;
  timer = window.setInterval(tick, TICK_MS);
  document.addEventListener("visibilitychange", onVisibility);
}

function stop() {
  if (timer === null) return;
  window.clearInterval(timer);
  timer = null;
  document.removeEventListener("visibilitychange", onVisibility);
  lastAttemptedAt.clear();
}

export function subscribeHub(sections: HubSection[], listener: Listener): () => void {
  const sub: Subscription = { sections, listener };
  subscriptions.add(sub);
  start();

  const first = window.setTimeout(() => void fetchSections(dueSections(Date.now())), 0);

  return () => {
    window.clearTimeout(first);
    subscriptions.delete(sub);
    if (subscriptions.size === 0) stop();
  };
}

export function refreshHub(sections: HubSection[]): Promise<void> {
  for (const section of sections) lastAttemptedAt.delete(section);
  return fetchSections(sections, { join: false });
}
