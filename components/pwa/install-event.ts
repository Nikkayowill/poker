"use client";

/**
 * Chrome fires `beforeinstallprompt` once, possibly before the page's own code arrives, so this listens from the
 * first import and remembers which page it fired on.
 */
export type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

type Kept = { event: BeforeInstallPromptEvent; path: string };

let kept: Kept | null = null;
const listeners = new Set<() => void>();

if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    kept = { event: event as BeforeInstallPromptEvent, path: window.location.pathname };
    listeners.forEach((listener) => listener());
  });
}

export function keptInstallPrompt(): Kept | null {
  return kept;
}

export function onInstallPrompt(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Chrome allows each event to be used once. */
export function spendInstallPrompt(): void {
  kept = null;
}
