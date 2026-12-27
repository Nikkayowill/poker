"use client";

import type { CSSProperties, ReactNode } from "react";
import clsx from "clsx";
import { useMinHoldFade } from "./use-min-hold-fade";

export function FadeSwap({
  ready,
  skeleton,
  children,
  minMs = 350,
  fadeMs = 220,
  className,
}: {
  ready: boolean;
  skeleton: ReactNode;
  children: ReactNode;
  minMs?: number;
  fadeMs?: number;
  className?: string;
}) {
  const phase = useMinHoldFade(!ready, { minMs, fadeMs });
  const showSkeleton = phase !== "hidden";
  const revealing = phase !== "visible";

  return (
    <div className={clsx("fade-swap", className)} style={{ "--fade-ms": `${fadeMs}ms` } as CSSProperties}>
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
