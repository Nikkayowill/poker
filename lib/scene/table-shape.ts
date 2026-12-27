export interface StadiumPoint {
  x: number;
  z: number;
}

export const STADIUM_CAP_SEGMENTS = 24;

export function stadiumStraightHalf(halfLength: number, halfWidth: number): number {
  return Math.max(0, halfLength - halfWidth);
}

export function stadiumOutline(
  halfLength: number,
  halfWidth: number,
  capSegments: number = STADIUM_CAP_SEGMENTS,
): StadiumPoint[] {
  const straightHalf = stadiumStraightHalf(halfLength, halfWidth);
  const points: StadiumPoint[] = [];

  for (let i = 0; i <= capSegments; i += 1) {
    const t = -Math.PI / 2 + (i / capSegments) * Math.PI;
    points.push({
      x: straightHalf + Math.cos(t) * halfWidth,
      z: Math.sin(t) * halfWidth,
    });
  }

  for (let i = 0; i <= capSegments; i += 1) {
    const t = Math.PI / 2 + (i / capSegments) * Math.PI;
    points.push({
      x: -straightHalf + Math.cos(t) * halfWidth,
      z: Math.sin(t) * halfWidth,
    });
  }

  return points;
}

export function offsetStadium(
  halfLength: number,
  halfWidth: number,
  delta: number,
): { halfLength: number; halfWidth: number } {
  return {
    halfLength: Math.max(0, halfLength + delta),
    halfWidth: Math.max(0, halfWidth + delta),
  };
}
