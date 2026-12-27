export interface StadiumPoint {
  x: number;
  z: number;
}

const CAP_SEGMENTS = 24;

export function stadiumOutline(halfLength: number, halfWidth: number): StadiumPoint[] {
  const straightHalf = Math.max(0, halfLength - halfWidth);
  const points: StadiumPoint[] = [];

  for (let i = 0; i <= CAP_SEGMENTS; i += 1) {
    const t = -Math.PI / 2 + (i / CAP_SEGMENTS) * Math.PI;
    points.push({
      x: straightHalf + Math.cos(t) * halfWidth,
      z: Math.sin(t) * halfWidth,
    });
  }

  for (let i = 0; i <= CAP_SEGMENTS; i += 1) {
    const t = Math.PI / 2 + (i / CAP_SEGMENTS) * Math.PI;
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
