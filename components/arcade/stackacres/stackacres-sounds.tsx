"use client";

import { useEffect } from "react";
import { useAppShell } from "@/components/shell/app-shell";
import { listenForTaps, setTapsMuted } from "@/lib/audio/stackacres-taps";

/** A sound for every press on the farm's page. */
export function StackAcresSounds() {
  const { soundEnabled } = useAppShell();
  useEffect(() => listenForTaps(window), []);
  useEffect(() => setTapsMuted(!soundEnabled), [soundEnabled]);
  return null;
}
