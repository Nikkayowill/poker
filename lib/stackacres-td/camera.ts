/** The free camera: how far the view may pan, and which zooms it is allowed to rest at. */

import type { Point } from "./movement";

const EXTRA_ZOOM_IN = 2;

export interface ZoomRange {
  min: number;
  max: number;
}

export function zoomRange(canvasW: number, canvasH: number, mapW: number, mapH: number, fitZoom: number): ZoomRange {
  const whole = Math.floor(Math.min(canvasW / Math.max(1, mapW), canvasH / Math.max(1, mapH)));
  const min = Math.max(1, Math.min(fitZoom, whole));
  return { min, max: Math.max(min, fitZoom + EXTRA_ZOOM_IN) };
}

/** The zoom a room opens at: the whole of it where it fits, but never below `readable` (nor above the farm's own zoom). */
export function roomZoom(canvasW: number, canvasH: number, mapW: number, mapH: number, fitZoom: number, step: 1 | 0.5 = 1, readable = 0): number {
  const fit = Math.min(canvasW / Math.max(1, mapW), canvasH / Math.max(1, mapH));
  const whole = Math.floor(fit / step) * step;
  return clampZoom(Math.max(whole, Math.min(readable, fitZoom)), zoomRange(canvasW, canvasH, mapW, mapH, fitZoom));
}

/** A wheel click is about 100 pixels. A trackpad pinch comes as a wheel with Ctrl held, a few pixels at a time. */
const WHEEL_NOTCH_PX = 60;
const PINCH_NOTCH_PX = 24;
const WHEEL_LINE_PX = 34;
const WHEEL_PAGE_PX = 400;

/**
 * Turns wheel movement into whole zoom steps: up is in, down is out. `carry` is what earlier events left over, so a
 * slow trackpad adds up and a fast wheel never jumps more than one step at once.
 */
export function wheelZoomSteps(carry: number, deltaY: number, deltaMode: number, pinch: boolean): { carry: number; steps: -1 | 0 | 1 } {
  const px = deltaMode === 1 ? deltaY * WHEEL_LINE_PX : deltaMode === 2 ? deltaY * WHEEL_PAGE_PX : deltaY;
  if (!Number.isFinite(px) || px === 0) return { carry, steps: 0 };
  // Turning the wheel back starts again from nothing.
  const kept = Math.sign(carry) === Math.sign(px) ? carry : 0;
  const total = kept + px / (pinch ? PINCH_NOTCH_PX : WHEEL_NOTCH_PX);
  if (Math.abs(total) < 1) return { carry: total, steps: 0 };
  return { carry: 0, steps: total > 0 ? -1 : 1 };
}

/** The next whole zoom in or out from wherever the view is, inside the range. */
export function steppedZoom(zoom: number, steps: number, range: ZoomRange): number {
  return clampZoom(steps > 0 ? Math.floor(zoom) + 1 : steps < 0 ? Math.ceil(zoom) - 1 : zoom, range);
}

export function clampZoom(zoom: number, range: ZoomRange): number {
  return Math.min(range.max, Math.max(range.min, zoom));
}

export function nearestWholeZoom(zoom: number, range: ZoomRange): number {
  return clampZoom(Math.round(clampZoom(zoom, range)), range);
}

export function clampCentre(centre: Point, viewW: number, viewH: number, mapW: number, mapH: number): Point {
  const axis = (value: number, view: number, map: number) =>
    view >= map ? map / 2 : Math.min(Math.max(value, view / 2), map - view / 2);
  return { x: axis(centre.x, viewW, mapW), y: axis(centre.y, viewH, mapH) };
}

/** How much of the top of the screen the clock, energy and Gold buttons cover, in CSS pixels. */
export const HUD_TOP_CSS = 52;

/** The same for the bar along the bottom while a room is being arranged. */
export const ARRANGE_BAR_CSS = 84;

/** The view's middle in a room, kept low enough that the back wall's stations stay clear of the buttons (`hud`, in map
 *  pixels). A room is short enough to fill a phone, so its top row would otherwise sit right under them. `foot` is what
 *  covers the bottom, and the front wall comes clear of it as the farmer walks down. */
export function roomCentreY(y: number, viewH: number, mapH: number, hud: number, foot = 0): number {
  if (viewH >= mapH + 2 * Math.max(hud, foot)) return mapH / 2;
  const top = viewH / 2 - hud;
  return Math.min(Math.max(y, top), Math.max(top, mapH + foot - viewH / 2));
}

interface Box {
  readonly left: number;
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
}

/** How far the view has to move for `box` to sit inside `clear`. A box too big to fit shows its left and top. */
export function nudgeIntoView(box: Box, clear: Box): Point {
  const axis = (from: number, to: number, start: number, end: number) =>
    from < start || to - from > end - start ? from - start : to > end ? to - end : 0;
  return { x: axis(box.left, box.right, clear.left, clear.right), y: axis(box.top, box.bottom, clear.top, clear.bottom) };
}

export function ease(from: number, to: number, rate: number, deltaMs: number): number {
  const t = 1 - Math.pow(1 - rate, Math.max(0, deltaMs) / 16);
  return from + (to - from) * t;
}

export function settled(from: number, to: number, epsilon: number): boolean {
  return Math.abs(to - from) <= epsilon;
}
