import type { CSSProperties } from "react";
import clsx from "clsx";

/** The HUD icons in public/stackacres-td/ui/icons/, cut from the Modern UI and Modern Farm packs (art/stackacres-td/brand/mui.py). */
export type PixelIconName =
  | "back" | "close" | "more" | "gear" | "plus" | "minus"
  | "coin" | "energy" | "water" | "map" | "journal" | "sound" | "mute"
  | "hand" | "hoe" | "can" | "pouch" | "bag" | "sack" | "build"
  | "wood" | "workers";

/** Tools are 16 art pixels, the rest 14. Both show at 2x. */
const LARGE: ReadonlySet<PixelIconName> = new Set(["hand", "hoe", "can", "pouch", "bag", "sack", "build", "wood"]);

export function StackAcresPixelIcon({ name, className }: { name: PixelIconName; className?: string }) {
  const limezu = name === "can" ? "tool-can" : name === "bag" ? "tool-bag" : name === "pouch" ? "seed-empty" : null;
  if (limezu) {
    return <span className={clsx("sa-asset-icon", className)} style={{ "--sa-asset": `url("/stackacres-td/icons/${limezu}-32.png")` } as CSSProperties} aria-hidden="true" />;
  }
  return (
    <span
      aria-hidden="true"
      className={clsx("sa-px", LARGE.has(name) && "sa-px-lg", className)}
      style={{ "--sa-px": `url("/stackacres-td/ui/icons/${name}.png")` } as CSSProperties}
    />
  );
}
