"use client";

import type { CSSProperties, ReactNode } from "react";
import clsx from "clsx";
import { useMinHoldFade } from "./use-min-hold-fade";

const FADE_MS = 220;

export function FadeSwap({
  ready,
  skeleton,
  children,
}: {
  ready: boolean;
  skeleton: ReactNode;
  children: ReactNode;
}) {
  const phase = useMinHoldFade(!ready, { minMs: 350, fadeMs: FADE_MS });
  const showSkeleton = phase !== "hidden";
  const revealing = phase !== "visible";

  return (
    <div className={"fade-swap"} style={{ "--fade-ms": `${FADE_MS}ms` } as CSSProperties}>
      {showSkeleton && (
        <div className={clsx("fade-swap-layer", "fade-swap-skeleton", revealing && "fade-swap-hidden")} aria-hidden="true">
          {skeleton}
        </div>
      )}
      {ready && (
        <div className={clsx("fade-swap-layer", "fade-swap-content", revealing && "fade-swap-shown")}>
          {children}
        </div>
      )}
    </div>
  );
}
