import clsx from "clsx";
import type { CSSProperties } from "react";
import type { SmartIcon } from "@/lib/stackacres/smart-action";

const BASE = "/stackacres-td/ui/mui";

const ART: Readonly<Record<SmartIcon, readonly [file: string, w: number, h: number]>> = {
  hand: ["cursor-hand", 26, 24],
  hoe: ["tool-hoe", 32, 32],
  can: ["tool-can", 32, 32],
  pouch: ["tool-seed-bag", 32, 32],
  fence: ["tool-fence", 32, 32],
  sprinkler: ["tool-sprinkler", 32, 32],
  cobble: ["glyph-cobble", 16, 16],
  axe: ["tool-axe", 32, 32],
  pick: ["tool-pick", 32, 32],
  rod: ["tool-rod", 32, 32],
  net: ["tool-net", 32, 32],
  bag: ["tool-bag", 32, 32],
  shop: ["glyph-shop", 22, 18],
  open: ["glyph-open", 20, 18],
  read: ["glyph-read", 16, 16],
  talk: ["glyph-talk", 20, 18],
  play: ["glyph-play", 10, 14],
  build: ["glyph-build", 16, 16],
  lift: ["glyph-lift", 20, 18],
  sleep: ["item-bed", 28, 30],
  search: ["item-search", 22, 20],
};

export function StackAcresMuiIcon({ name, className }: { name: SmartIcon; className?: string }) {
  const [file, w, h] = ART[name];
  return (
    <span
      aria-hidden="true"
      className={clsx("sa-mui", className)}
      style={{ "--mui": `url("${BASE}/${file}.${name === "net" ? "svg" : "png"}")`, width: `var(--slot-icon-width, ${w}px)`, height: `var(--slot-icon-height, ${h}px)` } as CSSProperties}
    />
  );
}
