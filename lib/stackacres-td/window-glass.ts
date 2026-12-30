/**
 * Finding the window glass in a building's picture, so that at night the panes themselves light up and not a blob
 * somewhere near them. Pure: works on plain pixel arrays.
 */

export interface PaneRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** The blue-grey the packs draw glass in. Roofs and signs are either far bigger or more saturated than this. */
export function isGlass(r: number, g: number, b: number, a: number): boolean {
  if (a < 200) return false;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  if (max < 140 || max !== b || max === min) return false;
  const saturation = (max - min) / max;
  if (saturation < 0.18 || saturation > 0.62) return false;
  const hue = 240 - (60 * (g - r)) / (max - min);
  return hue >= 190 && hue <= 232;
}

/** A window marked by hand, in its picture's own pixels. `slate` is one glazed in dark slate, not the usual blue. */
export interface MarkedPane extends PaneRect {
  slate?: boolean;
}

/** Unlit slate glass: grey leaning blue and dark. Walls and roofs are painted in it too, so it is only looked for
 *  inside a window somebody marked. */
export function isDarkGlass(r: number, g: number, b: number, a: number): boolean {
  return a >= 200 && Math.abs(r - g) < 10 && b - r >= 12 && b < 125;
}

const MIN_PIXELS = 12;
/** Thinner than this is a glint on corrugated iron or a slat, not a pane. */
const MIN_SIDE = 3;
const MIN_FILL = 0.45;
const MAX_W = 48;
const MAX_H = 40;
/** Glass higher up than this share of the picture is a roof, a skylight or the sky. */
const ABOVE = 0.3;
/** Panes this close are one window with a frame across it. */
const MULLION = 3;

/** The windows in an RGBA picture: its connected patches of glass that are the size and shape of a window. */
export function findPanes(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  known: readonly MarkedPane[] = [],
): { panes: PaneRect[]; mask: Uint8Array } {
  const glass = new Uint8Array(width * height);
  for (let i = 0; i < glass.length; i += 1) glass[i] = isGlass(data[i * 4], data[i * 4 + 1], data[i * 4 + 2], data[i * 4 + 3]) ? 1 : 0;
  const mask = new Uint8Array(width * height);
  const seen = new Uint8Array(width * height);
  const found: PaneRect[] = [];
  const stack: number[] = [];
  for (let start = 0; start < glass.length; start += 1) {
    if (!glass[start] || seen[start]) continue;
    const patch: number[] = [];
    let left = width;
    let right = 0;
    let top = height;
    let bottom = 0;
    seen[start] = 1;
    stack.push(start);
    while (stack.length > 0) {
      const at = stack.pop()!;
      patch.push(at);
      const x = at % width;
      const y = (at - x) / width;
      left = Math.min(left, x);
      right = Math.max(right, x);
      top = Math.min(top, y);
      bottom = Math.max(bottom, y);
      for (const next of [x > 0 ? at - 1 : -1, x < width - 1 ? at + 1 : -1, at - width, at + width]) {
        if (next < 0 || next >= glass.length || seen[next] || !glass[next]) continue;
        seen[next] = 1;
        stack.push(next);
      }
    }
    const w = right - left + 1;
    const h = bottom - top + 1;
    if (patch.length < MIN_PIXELS || patch.length / (w * h) < MIN_FILL) continue;
    if (w > MAX_W || h > MAX_H || Math.min(w, h) < MIN_SIDE || top < height * ABOVE) continue;
    for (const at of patch) mask[at] = 1;
    found.push({ x: left, y: top, w, h });
  }
  // Windows a person pointed out: glass too like the walls to be told by colour, or panes too small to pass for one.
  for (const { slate, ...pane } of known) {
    const glassy = slate ? isDarkGlass : isGlass;
    let any = false;
    for (let y = Math.max(0, pane.y); y < Math.min(height, pane.y + pane.h); y += 1) {
      for (let x = Math.max(0, pane.x); x < Math.min(width, pane.x + pane.w); x += 1) {
        const p = (y * width + x) * 4;
        if (!glassy(data[p], data[p + 1], data[p + 2], data[p + 3])) continue;
        mask[y * width + x] = 1;
        any = true;
      }
    }
    if (any) found.push(pane);
  }
  return { panes: joinPanes(found), mask };
}

/** Panes a mullion apart are lit, and covered, as one window. */
export function joinPanes(panes: readonly PaneRect[]): PaneRect[] {
  const out = panes.map((pane) => ({ ...pane }));
  let joined = true;
  while (joined) {
    joined = false;
    for (let i = 0; i < out.length && !joined; i += 1) {
      for (let j = i + 1; j < out.length && !joined; j += 1) {
        const a = out[i];
        const b = out[j];
        if (b.x > a.x + a.w + MULLION || a.x > b.x + b.w + MULLION) continue;
        if (b.y > a.y + a.h + MULLION || a.y > b.y + b.h + MULLION) continue;
        const x = Math.min(a.x, b.x);
        const y = Math.min(a.y, b.y);
        out[i] = { x, y, w: Math.max(a.x + a.w, b.x + b.w) - x, h: Math.max(a.y + a.h, b.y + b.h) - y };
        out.splice(j, 1);
        joined = true;
      }
    }
  }
  return out;
}

/** A wide window in upright strips, so somebody in front of one end leaves the other lit. */
export function paneStrips(pane: PaneRect): PaneRect[] {
  const count = Math.max(1, Math.ceil(pane.w / STRIP));
  return Array.from({ length: count }, (_, i) => {
    const x = pane.x + Math.round((pane.w * i) / count);
    return { x, y: pane.y, w: pane.x + Math.round((pane.w * (i + 1)) / count) - x, h: pane.h };
  });
}

const STRIP = 12;

/** Something standing in front of a wall: a person at their feet, or a piece the player set down, with its own size. */
export interface Cover {
  x: number;
  y: number;
  halfWidth?: number;
  height?: number;
}

/** How tall a pane still shows with people and pieces in front of it: each covers it from its top down. */
export function paneShowing(pane: PaneRect, base: number, covers: readonly Cover[]): number {
  let showing = pane.h;
  for (const cover of covers) {
    const reach = pane.w / 2 + (cover.halfWidth ?? PERSON_HALF_WIDTH);
    if (cover.y <= base || Math.abs(cover.x - (pane.x + pane.w / 2)) >= reach) continue;
    showing = Math.min(showing, Math.max(0, Math.round(cover.y - (cover.height ?? PERSON_HEIGHT) - pane.y)));
  }
  return showing;
}

/** Whether a piece the player set down stands over this spot on the ground. People never do: light falls round them. */
export function groundCovered(at: { x: number; y: number }, covers: readonly Cover[]): boolean {
  return covers.some(
    (cover) =>
      cover.halfWidth !== undefined &&
      cover.height !== undefined &&
      Math.abs(cover.x - at.x) < cover.halfWidth &&
      at.y < cover.y &&
      at.y > cover.y - cover.height,
  );
}

/** Whether a lamp standing at `foot` has a piece in front of it tall enough to hide its head. */
export function lampHidden(head: { x: number; y: number }, foot: number, covers: readonly Cover[]): boolean {
  return covers.some(
    (cover) =>
      cover.halfWidth !== undefined &&
      cover.height !== undefined &&
      cover.y > foot &&
      Math.abs(cover.x - head.x) < cover.halfWidth &&
      head.y > cover.y - cover.height,
  );
}

const PERSON_HEIGHT = 30;
const PERSON_HALF_WIDTH = 8;
