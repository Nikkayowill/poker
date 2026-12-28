"use client";

import { useEffect, useRef } from "react";
import type { CSSProperties } from "react";
import clsx from "clsx";
import { paintIcon, type PainterName } from "./stackacres-art";
import { LIMEZU_PRODUCE_ASSET, LIMEZU_SEED_ASSET } from "./stock-icon";

interface StackAcresIconProps {
  name: PainterName;
  size?: number;
  className?: string;
  variant?: "produce" | "seed";
}

export function StackAcresIcon({ name, size = 24, className, variant = "produce" }: StackAcresIconProps) {
  const ref = useRef<HTMLCanvasElement>(null);
  const assets: Partial<Record<PainterName, string>> = variant === "seed" ? LIMEZU_SEED_ASSET : LIMEZU_PRODUCE_ASSET;
  const asset = assets[name];
  const assetSize = size <= 16 ? 16 : size <= 24 ? 24 : 32;

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas || asset) return;
    const pending = paintIcon(canvas, name, size);
    if (!pending) return;
    const repaint = () => paintIcon(canvas, name, size);
    pending.addEventListener("load", repaint);
    return () => pending.removeEventListener("load", repaint);
  }, [asset, name, size]);

  if (asset) {
    return (
      <span
        className={clsx("sa-asset-icon", className)}
        style={{
          "--sa-asset": `url("/stackacres-td/icons/${asset}-${assetSize}.png")`,
          width: size,
          height: size,
        } as CSSProperties}
        aria-hidden="true"
      />
    );
  }

  return <canvas ref={ref} className={clsx("sa-ico", className)} style={{ "--sa-ico-size": `${size}px` } as CSSProperties} aria-hidden="true" />;
}
