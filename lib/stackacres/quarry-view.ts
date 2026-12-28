/** How a woods animal on the map is drawn: side on, or coming toward or going away from the player. */
export type QuarryView = "side" | "toward" | "away";

export interface Heading {
  x: number;
  y: number;
  view: QuarryView;
}

export const newHeading = (): Heading => ({ x: 0, y: 0, view: "side" });

/** How long a change of direction takes to show, so a zigzag path doesn't flicker. */
const SETTLES_MS = 160;
/** It is drawn head or tail on only once it goes this much more down the map than across it. */
const STEEP = 1.3;

/** Takes the step it has just made and says which way to draw it. Standing still keeps the last one. */
export function turned(heading: Heading, dx: number, dy: number, delta: number): QuarryView {
  if (dx === 0 && dy === 0) return heading.view;
  const share = Math.min(1, delta / SETTLES_MS);
  heading.x += (dx - heading.x) * share;
  heading.y += (dy - heading.y) * share;
  const across = Math.abs(heading.x);
  const down = Math.abs(heading.y);
  const way = heading.y > 0 ? "toward" : "away";
  if (down > across * STEEP) heading.view = way;
  else if (across > down * STEEP || heading.view !== way) heading.view = "side";
  return heading.view;
}

/** The head-on or tail-on frame for one on the move, by the map px it has covered. */
export function goingFrame(view: Exclude<QuarryView, "side">, running: boolean, covered: number): string {
  // 0 stands, 1 and 2 step, 3 is off the ground.
  if (running) return `${view}${Math.floor(covered / 12) % 2 === 0 ? 3 : 0}`;
  return `${view}${[1, 0, 2, 0][Math.floor(covered / 5) % 4]}`;
}
