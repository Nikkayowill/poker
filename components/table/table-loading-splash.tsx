"use client";

import { useEffect, useState } from "react";
import clsx from "clsx";
import { StackChipsMark } from "@/components/brand/stackchips-mark";
import { useMinHoldFade } from "@/components/loading/use-min-hold-fade";

const FLAVOR_LINES = [
  "Racking the chips…",
  "Warming up the felt…",
  "Dealing you in…",
  "Finding your seat…",
] as const;

const FLAVOR_INTERVAL_MS = 1800;
const MIN_VISIBLE_MS = 450;
const FADE_MS = 350;

/** Backstop for a scene that never reports ready, or the splash would sit over a working table forever. */
const AUTO_HIDE_MS = 11_000;

export function TableLoadingSplash({ active }: { active: boolean }) {
  const [backstopExpired, setBackstopExpired] = useState(false);
  const effectiveActive = active && !backstopExpired;
  const phase = useMinHoldFade(effectiveActive, { minMs: MIN_VISIBLE_MS, fadeMs: FADE_MS });
  const [flavorIndex, setFlavorIndex] = useState(0);

  useEffect(() => {
    if (!active) {
      const timer = window.setTimeout(() => setBackstopExpired(false), 0);
      return () => window.clearTimeout(timer);
    }
    const timer = window.setTimeout(() => setBackstopExpired(true), AUTO_HIDE_MS);
    return () => window.clearTimeout(timer);
  }, [active]);

  useEffect(() => {
    if (phase === "hidden") return;
    const timer = setInterval(() => {
      setFlavorIndex((index) => (index + 1) % FLAVOR_LINES.length);
    }, FLAVOR_INTERVAL_MS);
    return () => clearInterval(timer);
  }, [phase]);

  if (phase === "hidden") return null;

  return (
    <div
      className={clsx("table-loading-splash", phase === "hiding" && "table-loading-splash-hiding")}
      role="status"
      aria-live="polite"
    >
      <StackChipsMark size={80} />
      <span className="table-loading-splash-spinner" aria-hidden="true" />
      <p className="table-loading-splash-flavor">{FLAVOR_LINES[flavorIndex]}</p>
    </div>
  );
}
