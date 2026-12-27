"use client";

/**
 * On a landscape phone the table box is sized from 100dvh, so the browser's toolbar shrinks its width as well.
 * This measures the borrowed height and gives the width back.
 */

import { useEffect } from "react";

const MAX_CHROME_PX = 200;

function isStandalone(): boolean {
  return window.matchMedia("(display-mode: standalone)").matches
    || (window.navigator as { standalone?: boolean }).standalone === true;
}

function measure(): number {
  if (isStandalone()) return 0;

  // Only the short-landscape shell locks to a fixed ratio at all; in every
  // other layout this property is inert, so there is nothing to measure.
  if (window.innerWidth < window.innerHeight) return 0;

  const screenWidth = Math.max(window.screen.width, window.screen.height);
  const screenHeight = Math.min(window.screen.width, window.screen.height);

  if (Math.abs(screenWidth - window.innerWidth) > 1) return 0;

  const shortfall = Math.round(screenHeight - window.innerHeight);
  if (!Number.isFinite(shortfall) || shortfall <= 1 || shortfall > MAX_CHROME_PX) return 0;
  return shortfall;
}

export function BrowserChromeWidth() {
  useEffect(() => {
    let written: number | null = null;
    let frame = 0;

    const write = () => {
      frame = 0;
      const next = measure();
      if (next === written) return;
      written = next;
      document.documentElement.style.setProperty("--browser-chrome-px", `${next}px`);
    };

    const schedule = () => {
      if (frame) return;
      frame = window.requestAnimationFrame(write);
    };

    write();
    // Covers the gap between first paint and the first real bounds change; the listeners below handle the rest.
    const timers = [80, 300, 900].map((ms) => window.setTimeout(write, ms));

    window.addEventListener("resize", schedule);
    window.addEventListener("orientationchange", schedule);
    window.addEventListener("pageshow", schedule);

    return () => {
      timers.forEach(window.clearTimeout);
      if (frame) window.cancelAnimationFrame(frame);
      window.removeEventListener("resize", schedule);
      window.removeEventListener("orientationchange", schedule);
      window.removeEventListener("pageshow", schedule);
    };
  }, []);

  return null;
}
