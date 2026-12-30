type Point = { x: number; y: number };
type Scene = {
  areaName: string;
  isRaining: boolean;
  farmerPoint(): Point;
  setStick(direction: Point | null): void;
};

// Passed directly to page.evaluate. Each window owns its clock, counters and one pending frame.
export async function sampleFrames({ area, walking, ms, expectedRain }: {
  area: string; walking: boolean; ms: number; expectedRain?: boolean;
}) {
  const { scene } = (window as unknown as { __stackacres: { scene: Scene } }).__stackacres;
  const raining = scene.isRaining;
  if (expectedRain !== undefined && raining !== expectedRain) {
    throw new Error(`${area}: expected ${expectedRain ? "rain" : "dry weather"} before sampling`);
  }
  let previous = scene.farmerPoint();
  const startX = previous.x;
  let direction = 1;
  let frames = 0;
  let movingFrames = 0;
  let distancePx = 0;
  let frame: number | undefined;
  let timer: number | undefined;
  const start = performance.now();
  try {
    if (walking) scene.setStick({ x: direction, y: 0 });
    await new Promise<void>((resolve, reject) => {
      const tick = () => {
        try {
          if (scene.areaName !== area) throw new Error(`Expected ${area}, found ${scene.areaName}`);
          if (scene.isRaining !== raining) throw new Error(`${area}: weather changed during sampling`);
          const point = scene.farmerPoint();
          const step = Math.hypot(point.x - previous.x, point.y - previous.y);
          frames++;
          if (step > 0) movingFrames++;
          distancePx += step;
          previous = point;
          // Pace near the spawn instead of holding right into a wall or an exit.
          if (walking && (direction > 0 ? point.x >= startX + 36 : point.x <= startX)) {
            direction *= -1;
            scene.setStick({ x: direction, y: 0 });
          }
          frame = requestAnimationFrame(tick);
        } catch (error) {
          reject(error);
        }
      };
      frame = requestAnimationFrame(tick);
      timer = window.setTimeout(resolve, ms);
    });
    const seconds = (performance.now() - start) / 1000;
    if (!frames || (walking ? movingFrames <= frames / 2 : movingFrames > 0)) {
      throw new Error(`${area} ${walking ? "walking" : "idle"}: farmer moved on ${movingFrames}/${frames} frames (${distancePx.toFixed(1)}px)`);
    }
    return { seconds, frames, movingFrames, distancePx, raining };
  } finally {
    if (frame !== undefined) cancelAnimationFrame(frame);
    clearTimeout(timer);
    if (walking) scene.setStick(null);
  }
}

export function contentLength(header: string | undefined): number | null {
  if (!header || !/^\d+$/.test(header)) return null;
  const bytes = Number(header);
  return Number.isSafeInteger(bytes) ? bytes : null;
}

export function summarizeLoad(requests: { url: string; bytes: number | null; type: string }[]) {
  const byType = new Map<string, { count: number; bytes: number | null; knownBytes: number; unknownCount: number }>();
  for (const { url, bytes, type } of requests) {
    const kind = url.startsWith("/_next/") ? "js-css(dev)" : url.startsWith("/api/") ? "api" : type;
    const row = byType.get(kind) ?? { count: 0, bytes: 0, knownBytes: 0, unknownCount: 0 };
    row.count++;
    if (bytes === null) row.unknownCount++;
    else row.knownBytes += bytes;
    row.bytes = row.unknownCount ? null : row.knownBytes;
    byType.set(kind, row);
  }
  return {
    load: Object.fromEntries(byType),
    apiCalls: requests.filter((r) => r.url.startsWith("/api/")).map((r) => r.url),
    biggestAssets: requests
      .filter((r): r is typeof r & { bytes: number } => !r.url.startsWith("/_next/") && r.bytes !== null)
      .sort((a, b) => b.bytes - a.bytes)
      .slice(0, 15)
      .map((r) => `${Math.round(r.bytes / 1024)}KB ${r.url}`),
  };
}
