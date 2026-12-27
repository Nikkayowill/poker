const NEAR_ANGLE_DEG = 90;

const RADIUS_X = 46;
const RADIUS_Y = 32;

const DESKTOP_CENTER_Y = 53.5;

const NARROW_RADIUS_X = 38;
const NARROW_BREAKPOINT_PX = 620;

const PORTRAIT_RADIUS_X = 37;
const PORTRAIT_RADIUS_Y = 33;

const LANDSCAPE_RADIUS_X = 43.5;
const LANDSCAPE_RADIUS_Y = 28;
const LANDSCAPE_CENTER_Y = 55;
const LANDSCAPE_MAX_HEIGHT_PX = 500;

export interface SeatEllipse {
  rx: number;
  ry: number;
  cy?: number;
}

export function radiiForTable(
  table: { width: number; height: number },
  viewport?: { width: number; height: number },
): SeatEllipse {
  if (viewport && isLandscapeBand(viewport)) {
    return { rx: LANDSCAPE_RADIUS_X, ry: LANDSCAPE_RADIUS_Y, cy: LANDSCAPE_CENTER_Y };
  }
  if (isPortrait(table)) return { rx: PORTRAIT_RADIUS_X, ry: PORTRAIT_RADIUS_Y, cy: 50 };
  return isNarrow(table.width)
    ? { rx: NARROW_RADIUS_X, ry: RADIUS_Y, cy: DESKTOP_CENTER_Y }
    : { rx: RADIUS_X, ry: RADIUS_Y, cy: DESKTOP_CENTER_Y };
}

export function isPortrait(table: { width: number; height: number }): boolean {
  return table.height > 0 && table.width / table.height < 1;
}

export function isLandscapeBand(viewport: { width: number; height: number }): boolean {
  return viewport.height > 0
    && viewport.height <= LANDSCAPE_MAX_HEIGHT_PX
    && viewport.width > viewport.height;
}

export function isNarrow(viewportWidth: number): boolean {
  return viewportWidth <= NARROW_BREAKPOINT_PX;
}

export function seatZ(depth: number): number {
  return 4 + Math.round(depth);
}

export interface SeatGeometry {
  x: number;
  y: number;
  depth: number;
  z: number;
  towardPot: { x: number; y: number };
}

export const RAIL_Z = 1;

export function seatGeometry(
  slot: number,
  count: number,
  radii: SeatEllipse = { rx: RADIUS_X, ry: RADIUS_Y, cy: DESKTOP_CENTER_Y },
): SeatGeometry {
  const theta = ((NEAR_ANGLE_DEG + (slot * 360) / count) * Math.PI) / 180;
  const centerY = radii.cy ?? 50;

  const x = 50 + radii.rx * Math.cos(theta);
  const y = centerY + radii.ry * Math.sin(theta);

  const depth = (Math.sin(theta) + 1) / 2;

  const inwardX = 50 - x;
  const inwardY = centerY - y;
  const dominant = Math.max(Math.abs(inwardX), Math.abs(inwardY)) || 1;

  return {
    x,
    y,
    depth,
    z: Math.round(depth * 100),
    towardPot: { x: inwardX / dominant, y: inwardY / dominant },
  };
}
