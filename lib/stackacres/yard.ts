/**
 * Where the Farmstead's yard sits on the map, as one offset. Must import nothing: ./world.ts and ./zones.ts are in
 * an import cycle and both read this.
 */

export interface YardPoint {
  x: number;
  y: number;
}

export interface YardRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export const YARD_DELTA: YardPoint = { x: -720, y: -175 };

export function yardPoint(x: number, y: number): YardPoint {
  return { x: x + YARD_DELTA.x, y: y + YARD_DELTA.y };
}

export function yardRect(x: number, y: number, width: number, height: number): YardRect {
  return { x: x + YARD_DELTA.x, y: y + YARD_DELTA.y, width, height };
}

export const CROP_FIELD: YardRect = yardRect(464, -81, 512, 512);
