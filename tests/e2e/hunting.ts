import type { Band, BandAnimal } from "@/lib/stackacres/hunt-band";
import type { HuntingWeapon } from "@/lib/stackacres/hunting";
import { expect, type Page } from "./fixtures";

type Point = { x: number; y: number };
interface Ground {
  band: Band;
  inSight(from: Point, weapon: HuntingWeapon): BandAnimal | null;
  hidden(from: Point, to: Point): boolean;
}
interface WoodsScene {
  pos: Point;
  woods: { bands: Map<string, { ground: Ground }> };
  isBlockedAt(at: Point): boolean;
  clientPointFor(x: number, y: number): Point;
}
type Handle = { __stackacres: { scene: WoodsScene }; __movedAt?: number };

/** Skips walking the trail in tests concerned with aiming and saving. The player still selects a visible animal. */
export async function pickWoodsAnimal(page: Page, habitat = "warren") {
  await page.waitForFunction((id) => {
    const world = window as unknown as Handle;
    const { scene } = world.__stackacres;
    const ground = scene.woods.bands.get(id)?.ground;
    if (!ground || ground.band.phase !== "feeding") return false;
    if (ground.inSight(scene.pos, "bow")) return true;
    if (performance.now() - (world.__movedAt ?? 0) < 1_200) return false;
    const { wind } = ground.band;
    const spot = ground.band.animals
      .filter((animal) => !animal.young)
      .flatMap((animal) => Array.from({ length: 24 }, (_, i) => {
        const turn = (i * Math.PI) / 12;
        return {
          animal,
          at: { x: animal.x + Math.cos(turn) * 82, y: animal.y + Math.sin(turn) * 82 },
          downwind: Math.cos(turn) * wind.x + Math.sin(turn) * wind.y,
        };
      }))
      .filter(({ animal, at }) => !scene.isBlockedAt(at) && !ground.hidden(animal, at))
      .sort((one, other) => other.downwind - one.downwind)[0];
    if (spot) {
      scene.pos = spot.at;
      world.__movedAt = performance.now();
    }
    return false;
  }, habitat, { timeout: 20_000, polling: 100 });

  const read = () => page.evaluate((id) => {
    const { scene } = (window as unknown as Handle).__stackacres;
    const animal = scene.woods.bands.get(id)?.ground.inSight(scene.pos, "bow");
    return animal ? scene.clientPointFor(animal.x, animal.y - 12) : null;
  }, habitat);
  let point = await read();
  await expect.poll(async () => {
    const next = await read();
    const ready = point && next && Math.hypot(next.x - point.x, next.y - point.y) < 4;
    point = next;
    return !!ready;
  }, { intervals: [80], timeout: 4_000 }).toBe(true);
  return point!;
}
