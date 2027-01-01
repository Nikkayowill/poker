/** The free camera: how far the view may pan, and which zooms it is allowed to rest at. */

import type { Point } from "./movement";

const EXTRA_ZOOM_IN = 2;

/** Snap the scroll in device pixels. With an odd canvas a centred sprite lands
 * exactly between two pixels. Ignore floating point noise from the earlier
 * world-coordinate snap so the tie always breaks the same way while walking. */
export function cameraEdge(centre: number, pixels: number, zoom: number): number {
  return Math.round(centre * zoom - pixels / 2 + 1e-8) / zoom;
}

export interface ZoomRange {
  min: number;
  max: number;
}

export function zoomRange(canvasW: number, canvasH: number, mapW: number, mapH: number, fitZoom: number): ZoomRange {
  const whole = Math.floor(Math.min(canvasW / Math.max(1, mapW), canvasH / Math.max(1, mapH)));
  const min = Math.max(1, Math.min(fitZoom, whole));
  return { min, max: Math.max(min, fitZoom + EXTRA_ZOOM_IN) };
}

/** Keep the wider city framing, then pull the desktop view back half a step. */
export function outdoorZoom(fit: number, city: boolean, touch: boolean, range: ZoomRange): number {
  if (touch) return fit;
  const base = city ? Math.round(fit * 0.8) : fit;
  return clampZoom(base - 0.5, range);
}

/** The zoom a room opens at: the whole of it where it fits, but never below `readable` (nor above the farm's own zoom). */
export function roomZoom(canvasW: number, canvasH: number, mapW: number, mapH: number, fitZoom: number, step: 1 | 0.5 = 1, readable = 0): number {
  const fit = Math.min(canvasW / Math.max(1, mapW), canvasH / Math.max(1, mapH));
  const whole = Math.floor(fit / step) * step;
  return clampZoom(Math.max(whole, Math.min(readable, fitZoom)), zoomRange(canvasW, canvasH, mapW, mapH, fitZoom));
}

/** At least this much in one event is a click of a real wheel. Less is a trackpad, or a mouse that scrolls smoothly. */
const WHEEL_CLICK_PX = 50;
/** A trackpad pinch comes as a wheel with Ctrl held, a few pixels at a time and with no coasting. */
const PINCH_NOTCH_PX = 30;
/** Events closer together than this are one swipe, with the coasting a trackpad adds after the fingers lift. */
const WHEEL_BURST_MS = 150;

export interface WheelState {
  /** What a pinch has added up to since its last step. */
  carry: number;
  /** When the last wheel event came, and which way it went. */
  at: number;
  way: number;
  /** Whether this run of events began with a click of a real wheel. A trackpad swipe starts small and grows. */
  clicks: boolean;
}
export const WHEEL_REST: WheelState = { carry: 0, at: Number.NEGATIVE_INFINITY, way: 0, clicks: false };

/**
 * Turns wheel movement into zoom steps: up is in, down is out, never more than one step an event.
 *
 * A click of a real wheel is a step. A swipe on a trackpad is hundreds of small events and a second of coasting, so
 * the whole swipe is one step, taken at its first event. A pinch has no coasting, so it adds up.
 */
export function wheelZoomSteps(
  state: WheelState,
  wheel: { deltaY: number; lines: boolean; pinch: boolean; at: number },
): { state: WheelState; steps: -1 | 0 | 1 } {
  const way = Math.sign(wheel.deltaY);
  if (!Number.isFinite(wheel.deltaY) || way === 0) return { state, steps: 0 };
  const fresh = wheel.at - state.at > WHEEL_BURST_MS || way !== state.way;
  const step = (way > 0 ? -1 : 1) as -1 | 1;
  const big = wheel.lines || Math.abs(wheel.deltaY) >= WHEEL_CLICK_PX;
  const clicks = fresh ? big : state.clicks;
  const next = { carry: 0, at: wheel.at, way, clicks };
  // The fast middle of a swipe is as big as a click, so only a run that began with a click steps on each one.
  if (big && clicks) return { state: next, steps: step };
  if (!wheel.pinch || big) return { state: next, steps: fresh ? step : 0 };
  const carry = (fresh ? 0 : state.carry) + Math.abs(wheel.deltaY) / PINCH_NOTCH_PX;
  return carry >= 1 ? { state: next, steps: step } : { state: { ...next, carry }, steps: 0 };
}

/** Safari on a Mac reports a trackpad pinch as a scale that grows from 1. This far past the last step is another. */
const PINCH_SCALE_STEP = 1.25;

export function pinchScaleStep(from: number, scale: number): -1 | 0 | 1 {
  if (!(from > 0) || !(scale > 0)) return 0;
  const ratio = scale / from;
  return ratio >= PINCH_SCALE_STEP ? 1 : ratio <= 1 / PINCH_SCALE_STEP ? -1 : 0;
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
