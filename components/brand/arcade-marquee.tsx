import type { CSSProperties } from "react";
import { StackChipsLogo } from "@/components/brand/stackchips-logo";

const TOP = 15;
const SIDE = 3;

type Side = "top" | "right" | "bottom" | "left";
const SIDES: { side: Side; count: number }[] = [
  { side: "top", count: TOP },
  { side: "right", count: SIDE },
  { side: "bottom", count: TOP },
  { side: "left", count: SIDE },
];

export function ArcadeMarquee() {
  let index = 0;
  return (
    <div className="arcade-marquee">
      {SIDES.map(({ side, count }) => (
        <span key={side} className={`arcade-marquee-bulbs arcade-marquee-bulbs-${side}`} aria-hidden="true">
          {Array.from({ length: count }, () => {
            const bulb = index++;
            return <span key={bulb} className="arcade-marquee-bulb" style={{ "--bulb": bulb } as CSSProperties} />;
          })}
        </span>
      ))}
      <StackChipsLogo className="entry-logo arcade-marquee-logo" />
      <span className="arcade-marquee-sub" aria-hidden="true">★ Online arcade ★</span>
    </div>
  );
}
