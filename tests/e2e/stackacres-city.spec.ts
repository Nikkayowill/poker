import { expect, test, type Page } from "./fixtures";
import { admitGuest, openSave, standAt } from "./farm";

/**
 * The City's two ways in, walked in the real engine: over the Homestead's west bridge and back, and in through
 * the grocery's front doors on the square and back out. lib/stackacres-td/city-area.test.ts pins the same
 * exits in the map data; this checks the scene actually takes the farmer through them.
 */

interface TopdownHandle {
  scene: {
    clientPointFor: (x: number, y: number) => { x: number; y: number };
    placeFarmer: (area: string, at: { x: number; y: number }) => Promise<void>;
    setClock: (hour: number | null) => void;
    areaName: string;
    travelling: boolean;
    pos: { x: number; y: number };
    textures: { exists: (key: string) => boolean };
  };
}

type Handle = { __stackacres: TopdownHandle };

async function tapMap(page: Page, x: number, y: number) {
  const at = await page.evaluate((p) => (window as unknown as Handle).__stackacres.scene.clientPointFor(p.x, p.y), { x, y });
  await page.mouse.click(at.x, at.y);
}

/** Waits until he's in `name` and the door's dissolve is over, since taps are ignored until then. */
async function arrived(page: Page, name: string) {
  const settled = () =>
    page.evaluate(() => {
      const { scene } = (window as unknown as Handle).__stackacres;
      return scene.travelling ? "" : scene.areaName;
    });
  await expect.poll(settled, { timeout: 10_000 }).toBe(name);
}

/** Whether the City's ground and one of its townsfolk are held in memory. */
const cityLoaded = (page: Page) =>
  page.evaluate(() => {
    const { textures } = (window as unknown as Handle).__stackacres.scene;
    return textures.exists("ground:city:0") && textures.exists("mabel");
  });

test("the Country Road's west end leads to the City, and the road east leads back", async ({ context, page }) => {
  await admitGuest(context);
  await openSave(page, { hour: 11 });
  // City art loads on approach and stays warm until the farmer leaves the bridge behind.
  expect(await cityLoaded(page)).toBe(false);

  await standAt(page, "roadside", { x: 60, y: 152 });
  await tapMap(page, 4, 152);
  await arrived(page, "city");
  await expect(page.locator(".sa-place-tag")).toHaveText("Town Square");
  expect(await cityLoaded(page)).toBe(true);

  await tapMap(page, 1690, 392);
  await arrived(page, "roadside");
  expect(await cityLoaded(page)).toBe(true);
  await standAt(page, "homestead", { x: 752, y: 464 });
  await expect.poll(() => cityLoaded(page)).toBe(false);
});

test("the grocery's front doors lead in from the square and back out onto it", async ({ context, page }) => {
  await admitGuest(context);
  await openSave(page, { hour: 11 });

  await standAt(page, "city", { x: 560, y: 432 });
  await tapMap(page, 560, 384);
  await arrived(page, "grocery");

  await tapMap(page, 224, 284);
  await arrived(page, "city");
  // Out on the step in front of the doors he went in by, not somewhere else on the map.
  const pos = await page.evaluate(() => ({ ...(window as unknown as Handle).__stackacres.scene.pos }));
  expect(Math.abs(pos.x - 560)).toBeLessThan(32);
  expect(Math.abs(pos.y - 420)).toBeLessThan(32);
});

test.describe("mobile city rendering", () => {
  test.use({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 3, hasTouch: true, isMobile: true });

  test("town culls distant walkers and scenery, then restores the canvas on exit", async ({ context, page }) => {
    await admitGuest(context);
    await openSave(page, { hour: 11 });
    const canvas = page.locator(".sa-world-topdown canvas");
    const size = () => canvas.evaluate((c: HTMLCanvasElement) => [c.width, c.height]);
    const farm = await size();
    await standAt(page, "city", { x: 494, y: 384 });
    expect((await size())[0]).toBeLessThanOrEqual(farm[0] * 2 / 3);
    // Pan to a dormant resident without reloading the area. The same sprite must wake
    // with the correct depth and be submitted on the new camera frame.
    const result = await page.evaluate(() => {
      type Sprite = { active: boolean; visible: boolean; cameraFilter: number; x: number; y: number; depth: number };
      const scene = (window as unknown as Handle).__stackacres.scene as TopdownHandle["scene"] & {
        npcSprites: Map<string, { sprite: Sprite }>;
        cameras: { main: { renderList: unknown[] } };
        takeCamera: () => void;
        centre: { x: number; y: number };
      };
      const camera = scene.cameras.main;
      const walkers = Array.from(scene.npcSprites.values(), ({ sprite }) => sprite);
      const sleeper = walkers.find(s => s.visible && !s.active && s.cameraFilter);
      if (!sleeper) throw Error("Expected a resident outside the market view");
      const submitted = camera.renderList.length;
      scene.takeCamera();
      scene.centre = { x: sleeper.x, y: sleeper.y };
      return {
        submitted,
        x: sleeper.x,
        y: sleeper.y,
      };
    });
    expect(result.submitted).toBeGreaterThan(0);
    expect(result.submitted).toBeLessThan(500);
    await expect.poll(() => page.evaluate(({ x, y }) => {
      const scene = (window as unknown as Handle).__stackacres.scene as TopdownHandle["scene"] & {
        npcSprites: Map<string, { sprite: { x: number; y: number; active: boolean; cameraFilter: number; depth: number } }>;
        cameras: { main: { renderList: unknown[] } };
      };
      const sprite = [...scene.npcSprites.values()].map(({ sprite }) => sprite).find((sprite) =>
        Math.abs(sprite.x - x) < 20 && Math.abs(sprite.y - y) < 20);
      return Boolean(sprite?.active && !sprite.cameraFilter && scene.cameras.main.renderList.includes(sprite) && sprite.depth === sprite.y);
    }, result), { message: "a culled resident wakes and renders after the camera moves" }).toBe(true);
    await standAt(page, "grocery", { x: 224, y: 240 });
    expect(await size()).toEqual(farm);
    await standAt(page, "homestead", { x: 512, y: 464 });
    expect(await size()).toEqual(farm);
  });
});
