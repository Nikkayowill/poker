/**
 * The racetrack table's geometry in metres: felt, rail, six seats, the dealer, and the perspective camera that
 * frames them.
 */

import { offsetStadium, stadiumOutline, type StadiumPoint } from "./table-shape";

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export const FLOOR_Y = 0;

export const TABLE_LENGTH_M = 2.13;
export const TABLE_WIDTH_M = 1.07;

export const RAIL_WIDTH = 0.08;

export const FELT_TOP_Y = 0.75;

export const RAIL_LIP_HEIGHT = 0.025;

export const SLAB_THICKNESS = 0.16;

export const SLAB_BOTTOM_Y = FELT_TOP_Y - SLAB_THICKNESS;

export const PEDESTAL_INSET = 0.42;

export const TABLE_OUTER = {
  halfLength: TABLE_LENGTH_M / 2,
  halfWidth: TABLE_WIDTH_M / 2,
} as const;

export const FELT = offsetStadium(TABLE_OUTER.halfLength, TABLE_OUTER.halfWidth, -RAIL_WIDTH);

export const PEDESTAL = offsetStadium(TABLE_OUTER.halfLength, TABLE_OUTER.halfWidth, -PEDESTAL_INSET);

export const SEAT_SETBACK = 0.16;

export const DEALER_SETBACK = 0.1;

export const SEATED_HEAD_Y = FELT_TOP_Y + 0.35;

export const DEALER_HEAD_Y = FELT_TOP_Y + 0.41;

export const SEAT_COUNT = 6;

const NEAR_ANGLE_DEG = 90;
const FAR_ANGLE_DEG = 270;

export const DEALER_ANGLE_DEG = FAR_ANGLE_DEG;

const SEAT_SPACING_DEG = 20;

export function seatAnglesDeg(count: number = SEAT_COUNT): number[] {
  const seats = Math.max(1, Math.floor(count));
  const opponents = seats - 1;
  const left = Math.ceil(opponents / 2);
  const right = opponents - left;
  return [
    NEAR_ANGLE_DEG,
    ...Array.from({ length: left }, (_, i) => FAR_ANGLE_DEG - (left - i) * SEAT_SPACING_DEG),
    ...Array.from({ length: right }, (_, i) => FAR_ANGLE_DEG + (i + 1) * SEAT_SPACING_DEG),
  ];
}

const SEAT_ANGLES_DEG: readonly number[] = seatAnglesDeg(SEAT_COUNT);

export const SEAT_LABELS: readonly string[] = [
  "seat0 · you (camera)",
  "seat1 · far left",
  "seat2 · left of dealer",
  "seat3 · dealer's left",
  "seat4 · dealer's right",
  "seat5 · far right",
];

/** The local player's slot. Drawn as a HUD along the bottom of the frame,
 * never as a figure at the table, since the camera sits in this chair. */
export const HERO_SLOT = 0;

const SEAT_RING = offsetStadium(TABLE_OUTER.halfLength, TABLE_OUTER.halfWidth, SEAT_SETBACK);
const DEALER_RING = offsetStadium(TABLE_OUTER.halfLength, TABLE_OUTER.halfWidth, DEALER_SETBACK);

interface StadiumRadii {
  halfLength: number;
  halfWidth: number;
}

function ringPoint(angleDeg: number, radii: StadiumRadii): { x: number; z: number } {
  const theta = (angleDeg * Math.PI) / 180;
  return { x: radii.halfLength * Math.cos(theta), z: radii.halfWidth * Math.sin(theta) };
}

export function seatAngleDeg(slot: number, count: number = SEAT_COUNT): number {
  const angles = count === SEAT_COUNT ? SEAT_ANGLES_DEG : seatAnglesDeg(count);
  return angles[Math.min(Math.max(slot, 0), angles.length - 1)];
}

const SEAT_OFFSET_PER_SEAT: Vec3[] = [
  { x: 0, y: 0, z: 0 },
  { x: 0, y: 0, z: 0 },
  { x: 0, y: 0, z: 0 },
  { x: 0.02, y: 0, z: -0.0 },
  { x: 0.0, y: 0, z: 0 },
  { x: 0, y: 0, z: 0 },
];

export function seatAnchor(slot: number, count: number = SEAT_COUNT): Vec3 {
  const { x, z } = ringPoint(seatAngleDeg(slot, count), SEAT_RING);
  const offset = SEAT_OFFSET_PER_SEAT[Math.min(Math.max(slot, 0), SEAT_OFFSET_PER_SEAT.length - 1)] ?? { x: 0, y: 0, z: 0 };
  return {
    x: x + offset.x,
    y: FLOOR_Y + offset.y,
    z: z + offset.z
  };
}

export function seatHead(slot: number, count: number = SEAT_COUNT): Vec3 {
  const seat = seatAnchor(slot, count);
  return { x: seat.x, y: SEATED_HEAD_Y, z: seat.z };
}

/** The dealer, at the centre of the far rail. Never one of the six seats. */
export function dealerAnchor(): Vec3 {
  const { x, z } = ringPoint(DEALER_ANGLE_DEG, DEALER_RING);
  return { x, y: FLOOR_Y, z };
}

export function dealerHead(): Vec3 {
  const dealer = dealerAnchor();
  return { x: dealer.x, y: DEALER_HEAD_Y, z: dealer.z };
}

export function seatShoulderRoom(slot: number, count: number = SEAT_COUNT): number {
  const here = seatAnchor(slot, count);
  let closest = Infinity;
  const neighbours: Vec3[] = [dealerAnchor()];
  for (let other = 1; other < count; other += 1) {
    if (other !== slot) neighbours.push(seatAnchor(other, count));
  }
  for (const neighbour of neighbours) {
    closest = Math.min(closest, Math.hypot(here.x - neighbour.x, here.z - neighbour.z));
  }
  return closest;
}

export function dealerShoulderRoom(count: number = SEAT_COUNT): number {
  const dealer = dealerAnchor();
  let closest = Infinity;
  for (let slot = 1; slot < count; slot += 1) {
    const seat = seatAnchor(slot, count);
    closest = Math.min(closest, Math.hypot(dealer.x - seat.x, dealer.z - seat.z));
  }
  return Number.isFinite(closest) ? closest : TABLE_WIDTH_M;
}

export const BOARD_DEPTH_FRACTION = 0.12;
export function communityCardsAnchor(): Vec3 {
  return { x: 0, y: FELT_TOP_Y, z: -FELT.halfWidth * BOARD_DEPTH_FRACTION };
}

export const BOARD_CARD_WIDTH_M = 0.063;

export const BOARD_CARD_REVEAL_GAP_FRACTION = 0.14;

export const BOARD_CARD_FLOP_OVERLAP_FRACTION = 0.06;

/** Between the board and the dealer, never under the board. */
export const POT_DEPTH_FRACTION = 0.74;
export function potAnchor(): Vec3 {
  return { x: 0, y: FELT_TOP_Y, z: -FELT.halfWidth * POT_DEPTH_FRACTION };
}

/** At or below this height the pot is laid flat: a tall column has no room under the board caption. */
export const MOBILE_LANDSCAPE_MAX_WIDTH_PX = 900;

/** The one place to change where a bet sits on screen: the chip pile and the DOM bet label both read it. */
export const CHIP_INSET_FRACTION = 0.88;
export const CHIP_INSET_PER_SEAT = [
  0.8,
  0.90,
  0.88,
  0.88,
  0.88,
  0.88,
];

export const CHIP_OFFSET_PER_SEAT: Vec3[] = [
  { x: 0, y: 0, z: 0 },
  { x: -0.10, y: 0, z: 0.12 },
  { x: -0.13, y: 0, z: 0 },
  { x: -0.10, y: 0, z: 0 },
  { x: 0.12, y: 0, z: 0 },
  { x: 0.20, y: 0, z: 0.07 },
];

export function chipAnchor(slot: number, count: number = SEAT_COUNT): Vec3 {
  const inset = CHIP_INSET_PER_SEAT[Math.min(Math.max(slot, 0), CHIP_INSET_PER_SEAT.length - 1)] ?? CHIP_INSET_FRACTION;
  const offset = CHIP_OFFSET_PER_SEAT[Math.min(Math.max(slot, 0), CHIP_OFFSET_PER_SEAT.length - 1)] ?? { x: 0, y: 0, z: 0 };
  const { x, z } = ringPoint(seatAngleDeg(slot, count), {
    halfLength: FELT.halfLength * inset,
    halfWidth: FELT.halfWidth * inset,
  });
  return {
    x: x + offset.x,
    y: FELT_TOP_Y + offset.y,
    z: z + offset.z
  };
}

/** The tray is on the rail, just outside the cloth. */
const TRAY_OFFSET = RAIL_WIDTH * 0.5;
const TRAY_RING = offsetStadium(FELT.halfLength, FELT.halfWidth, TRAY_OFFSET);
export function seatTrayAnchor(slot: number, count: number = SEAT_COUNT): Vec3 {
  const { x, z } = stadiumRayPoint(seatAngleDeg(slot, count), TRAY_RING);
  return { x, y: FELT_TOP_Y, z };
}

export function stadiumRayPoint(
  angleDeg: number,
  radii: StadiumRadii,
): { x: number; z: number } {
  const theta = (angleDeg * Math.PI) / 180;
  const cx = Math.cos(theta);
  const cz = Math.sin(theta);
  const width = radii.halfWidth;
  const straightHalf = Math.max(0, radii.halfLength - width);

  if (Math.abs(cz) > 1e-9) {
    const t = width / Math.abs(cz);
    if (Math.abs(t * cx) <= straightHalf) return { x: t * cx, z: t * cz };
  }
  const along = straightHalf * Math.abs(cx);
  const t = along + Math.sqrt(Math.max(0, along * along - straightHalf * straightHalf + width * width));
  return { x: t * cx, z: t * cz };
}

export const PAYOUT_INSET_FRACTION = 0.82;
export function payoutAnchor(slot: number, count: number = SEAT_COUNT): Vec3 {
  const { x, z } = ringPoint(seatAngleDeg(slot, count), {
    halfLength: FELT.halfLength * PAYOUT_INSET_FRACTION,
    halfWidth: FELT.halfWidth * PAYOUT_INSET_FRACTION,
  });
  return { x, y: FELT_TOP_Y, z };
}

export const BUTTON_INSET_FRACTION = 0.88;
export function dealerButtonAnchor(slot: number, count: number = SEAT_COUNT): Vec3 {
  const { x, z } = ringPoint(seatAngleDeg(slot, count), {
    halfLength: FELT.halfLength * BUTTON_INSET_FRACTION,
    halfWidth: FELT.halfWidth * BUTTON_INSET_FRACTION,
  });
  return { x, y: FELT_TOP_Y, z };
}

export const CHIP_RADIUS_M = 0.0195;

export function feltOutline(capSegments?: number): StadiumPoint[] {
  return stadiumOutline(FELT.halfLength, FELT.halfWidth, capSegments);
}

export function tableOutline(capSegments?: number): StadiumPoint[] {
  return stadiumOutline(TABLE_OUTER.halfLength, TABLE_OUTER.halfWidth, capSegments);
}

export function pedestalOutline(capSegments?: number): StadiumPoint[] {
  return stadiumOutline(PEDESTAL.halfLength, PEDESTAL.halfWidth, capSegments);
}

export const CAMERA_ELEVATION_DEG = 28;

export const CAMERA_FOV_DEG = 34;

export const CAMERA_AIM_DEPTH = -0.1;

export interface Camera {
  position: Vec3;
  target: Vec3;
  focal: number;
  cx: number;
  cy: number;
}

export interface Frame {
  width: number;
  height: number;
  hudFraction?: number;
}

export interface ScreenPoint {
  x: number;
  y: number;
  depth: number;
}

export function project(camera: Camera, point: Vec3): ScreenPoint {
  const forward = normalize(subtract(camera.target, camera.position));
  // The camera never rolls or yaws off the table's own axis, so right is
  // simply world X and up falls out of the cross product.
  const right: Vec3 = { x: 1, y: 0, z: 0 };
  const up = cross(right, forward);

  const relative = subtract(point, camera.position);
  const depth = dot(relative, forward);
  const safeDepth = Math.abs(depth) < 1e-6 ? 1e-6 : depth;
  return {
    x: camera.cx + (camera.focal * dot(relative, right)) / safeDepth,
    y: camera.cy - (camera.focal * dot(relative, up)) / safeDepth,
    depth,
  };
}

function subtract(a: Vec3, b: Vec3): Vec3 {
  return { x: a.x - b.x, y: a.y - b.y, z: a.z - b.z };
}

function dot(a: Vec3, b: Vec3): number {
  return a.x * b.x + a.y * b.y + a.z * b.z;
}

function cross(a: Vec3, b: Vec3): Vec3 {
  return {
    x: a.y * b.z - a.z * b.y,
    y: a.z * b.x - a.x * b.z,
    z: a.x * b.y - a.y * b.x,
  };
}

function normalize(v: Vec3): Vec3 {
  const length = Math.hypot(v.x, v.y, v.z) || 1;
  return { x: v.x / length, y: v.y / length, z: v.z / length };
}

export function cameraAtDistance(frame: Frame, distance: number): Camera {
  const elevation = (CAMERA_ELEVATION_DEG * Math.PI) / 180;
  const target: Vec3 = { x: 0, y: FELT_TOP_Y, z: CAMERA_AIM_DEPTH };
  return {
    position: {
      x: 0,
      y: target.y + Math.sin(elevation) * distance,
      z: target.z + Math.cos(elevation) * distance,
    },
    target,
    focal: frame.height / 2 / Math.tan((CAMERA_FOV_DEG * Math.PI) / 180 / 2),
    cx: frame.width / 2,
    cy: frame.height / 2,
  };
}

const SIDE_MARGIN = 0.08;
const TOP_MARGIN = 0.04;

function framingPoints(): Vec3[] {
  const points: Vec3[] = [];
  for (const point of tableOutline()) {
    if (point.z <= 0) points.push({ x: point.x, y: FELT_TOP_Y + RAIL_LIP_HEIGHT, z: point.z });
  }
  for (let slot = 0; slot < SEAT_COUNT; slot += 1) {
    if (slot === HERO_SLOT) continue;
    points.push(seatHead(slot));
  }
  points.push(dealerHead());
  return points;
}

function widthPoints(): Vec3[] {
  return tableOutline()
    .map((point) => ({ x: point.x, y: FELT_TOP_Y + RAIL_LIP_HEIGHT, z: point.z }))
    .concat(framingPoints());
}

interface Span {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

/** The projected extent of `points`, or null if any is behind the lens. */
function framingSpan(camera: Camera, points: Vec3[]): Span | null {
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const point of points) {
    const screen = project(camera, point);
    if (screen.depth <= 0) return null;
    minX = Math.min(minX, screen.x);
    maxX = Math.max(maxX, screen.x);
    minY = Math.min(minY, screen.y);
    maxY = Math.max(maxY, screen.y);
  }
  return { minX, maxX, minY, maxY };
}

const MIN_CAMERA_DISTANCE = 0.5;
const MAX_CAMERA_DISTANCE = 20;
const FIT_ITERATIONS = 40;

export function fitCamera(frame: Frame): Camera {
  const vertical = framingPoints();
  const horizontal = widthPoints();
  const usableWidth = frame.width * (1 - 2 * SIDE_MARGIN);
  const usableTop = frame.height * TOP_MARGIN;
  const usableBottom = frame.height * (1 - (frame.hudFraction ?? 0));
  const usableHeight = usableBottom - usableTop;

  const fits = (distance: number): boolean => {
    const camera = cameraAtDistance(frame, distance);
    const across = framingSpan(camera, horizontal);
    const down = framingSpan(camera, vertical);
    if (!across || !down) return false;
    return across.maxX - across.minX <= usableWidth && down.maxY - down.minY <= usableHeight;
  };

  let distance = MAX_CAMERA_DISTANCE;
  if (fits(MAX_CAMERA_DISTANCE)) {
    let low = MIN_CAMERA_DISTANCE;
    let high = MAX_CAMERA_DISTANCE;
    for (let i = 0; i < FIT_ITERATIONS; i += 1) {
      const mid = (low + high) / 2;
      if (fits(mid)) high = mid;
      else low = mid;
    }
    distance = high;
  }

  const base = cameraAtDistance(frame, distance);
  const across = framingSpan(base, horizontal);
  const down = framingSpan(base, vertical);
  if (!across || !down) return base;

  return {
    ...base,
    cx: base.cx + (frame.width / 2 - (across.minX + across.maxX) / 2),
    cy: base.cy + (usableTop - down.minY),
  };
}

export const DESKTOP_LANDSCAPE_FRAME: Frame = { width: 1600, height: 900, hudFraction: 0.2 };
export const MOBILE_LANDSCAPE_FRAME: Frame = { width: 844, height: 390, hudFraction: 0.24 };

export interface DebugMarker {
  id: string;
  label: string;
  position: Vec3;
  kind: "seat" | "dealer" | "felt" | "button";
}

export function debugMarkers(): DebugMarker[] {
  const seats: DebugMarker[] = SEAT_LABELS.map((label, slot) => ({
    id: `seat${slot}`,
    label,
    position: seatHead(slot),
    kind: "seat",
  }));
  return [
    ...seats,
    { id: "dealerAnchor", label: "dealer", position: dealerHead(), kind: "dealer" },
    { id: "communityCards", label: "board", position: communityCardsAnchor(), kind: "felt" },
    { id: "pot", label: "pot", position: potAnchor(), kind: "felt" },
    { id: "button", label: "button", position: dealerButtonAnchor(1), kind: "button" },
  ];
}
