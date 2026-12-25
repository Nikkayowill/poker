"use client";

/**
 * Chrome fires `beforeinstallprompt` once, soon after the page loads, which can be before the farm's code
 * has arrived. This listens from the first import (the app shell) and keeps the event, along with the page
 * it was fired on, because it installs whatever that page's manifest describes.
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
