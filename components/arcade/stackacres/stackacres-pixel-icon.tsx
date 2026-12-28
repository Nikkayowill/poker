import type { CSSProperties } from "react";
import clsx from "clsx";

type PixelIconName =
  | "back" | "close" | "more" | "plus"
  | "coin" | "energy" | "map" | "journal" | "sound" | "mute"
  | "build" | "wood" | "workers";

const LARGE: ReadonlySet<PixelIconName> = new Set(["build", "wood"]);

export function StackAcresPixelIcon({ name, className }: { name: PixelIconName; className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={clsx("sa-px", LARGE.has(name) && "sa-px-lg", className)}
      style={{ "--sa-px": `url("/stackacres-td/ui/icons/${name}.png")` } as CSSProperties}
    />
  );
}
