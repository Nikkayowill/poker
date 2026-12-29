import { expect, test, type Page } from "./fixtures";
import { admitGuest, openSave, standAt } from "./farm";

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

async function arrived(page: Page, name: string) {
  const settled = () =>
    page.evaluate(() => {
      const { scene } = (window as unknown as Handle).__stackacres;
      return scene.travelling ? "" : scene.areaName;
    });
  await expect.poll(settled, { timeout: 10_000 }).toBe(name);
}

const cityLoaded = (page: Page) =>
  page.evaluate(() => {
    const { textures } = (window as unknown as Handle).__stackacres.scene;
    return textures.exists("ground:city:0") && textures.exists("mabel");
  });

test("the Country Road's west end leads to the City, and the road east leads back", async ({ context, page }) => {
  await admitGuest(context);
  await openSave(page, { hour: 11 });
  expect(await cityLoaded(page)).toBe(false);

  await standAt(page, "roadside", { x: 60, y: 152 });
  await tapMap(page, 4, 152);
  await arrived(page, "city");
  await expect(page.locator(".sa-place-tag")).toHaveText("Town Square");
  expect(await cityLoaded(page)).toBe(true);

  await tapMap(page, 2490, 408);
  await arrived(page, "roadside");
  expect(await cityLoaded(page)).toBe(true);
  await standAt(page, "homestead", { x: 752, y: 464 });
  await expect.poll(() => cityLoaded(page)).toBe(false);
});

test("the grocery's front doors lead in from the square and back out onto it", async ({ context, page }) => {
  await admitGuest(context);
  await openSave(page, { hour: 11 });

  await standAt(page, "city", { x: 1528, y: 288 });
  await tapMap(page, 1528, 240);
  await arrived(page, "grocery");

  await tapMap(page, 224, 284);
  await arrived(page, "city");
  const pos = await page.evaluate(() => ({ ...(window as unknown as Handle).__stackacres.scene.pos }));
  expect(Math.abs(pos.x - 1528)).toBeLessThan(32);
  expect(Math.abs(pos.y - 280)).toBeLessThan(32);
});

test.describe("mobile city rendering", () => {
  test.use({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 3, hasTouch: true, isMobile: true });

  test("town culls distant walkers and scenery, then restores the canvas on exit", async ({ context, page }) => {
    await admitGuest(context);
    await openSave(page, { hour: 11 });
    const canvas = page.locator(".sa-world-topdown canvas");
    const size = () => canvas.evaluate((c: HTMLCanvasElement) => [c.width, c.height]);
    const farm = await size();
    await standAt(page, "city", { x: 828, y: 632 });
    expect((await size())[0]).toBeLessThanOrEqual(farm[0] * 2 / 3);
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

test.describe("city wayfinding", () => {
  test.use({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });

  test("the two shopping centre doors serve one shop and Food Street marks closed fronts", async ({ context, page }) => {
    await admitGuest(context);
    await openSave(page, { hour: 11 });
    await standAt(page, "city", { x: 2000, y: 264 });
    const sign = (tag: string) => page.locator(`[data-city-sign="${tag}"]`);
    await expect(sign("mall")).toHaveText("Shopping CentreShop");
    await tapMap(page, 2000, 222);
    const store = page.getByRole("dialog", { name: "Ray's Shop" });
    await expect(store).toBeVisible();
    await store.getByRole("button", { name: "Close" }).click();
    await tapMap(page, 2096, 222);
    await expect(store).toBeVisible();
    await store.getByRole("button", { name: "Close" }).click();
    await standAt(page, "city", { x: 952, y: 1352 });
    await expect(sign("icecream")).toHaveText("Ice CreamClosed");
    await expect(sign("bakeshop")).toHaveText("Bake ShopShop");
    await tapMap(page, 1048, 1312);
    const board = page.getByRole("dialog", { name: "The bakery is for sale" });
    await expect(board).toBeVisible();
    await board.getByRole("button", { name: "Work a shift" }).click();
    await arrived(page, "restaurant");
    const pin = await page.evaluate(() => {
      const scene = (window as unknown as Handle).__stackacres.scene as TopdownHandle["scene"] & {
        mapPin: () => { area: string; x: number; y: number };
      };
      return scene.mapPin();
    });
    expect(pin).toEqual({ area: "city", x: 1048 / 16, y: 1352 / 16 });
  });

  test("the sign opens the market and Southbank homes show their purchase status", async ({ context, page }) => {
    await admitGuest(context);
    await openSave(page, { hour: 11 });
    const sign = (tag: string) => page.locator(`[data-city-sign="${tag}"]`);
    const tapSign = async (tag: string) => {
      const bounds = await sign(tag).boundingBox();
      if (!bounds) throw new Error(`No visible sign for ${tag}`);
      await page.touchscreen.tap(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2);
    };
    await standAt(page, "city", { x: 1528, y: 288 });
    await expect(sign("grocery")).toHaveText("MarketEnter");
    await expect(sign("bakery")).toHaveText("BakeryShop");
    await expect(sign("tailor")).toHaveText("TailorClosed");
    await tapSign("grocery");
    await arrived(page, "grocery");
    await expect(sign("grocery")).toHaveCount(0);
    await standAt(page, "city", { x: 192, y: 1224 });
    await expect(sign("home:iris")).toHaveText("Iris's HouseLocked");
    await tapSign("home:iris");
    await expect(page.getByRole("dialog", { name: "Iris's House" })).toBeVisible();
  });
});

test("the city plays the market door and fountain and keeps reduced motion still", async ({ context, page }) => {
  await admitGuest(context);
  await openSave(page, { hour: 11 });
  await standAt(page, "city", { x: 1528, y: 288 });
  const read = () => page.evaluate(() => {
    type Loop = { spec: { door?: string; replaces?: string; frames: string[] }; sprite: { visible: boolean; frame: { name: string } } };
    const scene = (window as unknown as Handle).__stackacres.scene as TopdownHandle["scene"] & { loops: { playing: Loop[] } };
    const door = scene.loops.playing.find(p => p.spec.door === "grocery")!;
    const fountain = scene.loops.playing.find(p => p.spec.replaces === "c108_0")!;
    return {
      open: door.sprite.visible && door.sprite.frame.name !== door.spec.frames[0],
      fountain: fountain.sprite.frame.name,
      first: fountain.spec.frames[0],
    };
  });
  expect((await read()).open).toBe(true);
  await standAt(page, "city", { x: 848, y: 636 });
  const first = await read();
  await expect.poll(async () => (await read()).fountain).not.toBe(first.fountain);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect.poll(read).toEqual({ open: false, fountain: first.first, first: first.first });
  await standAt(page, "city", { x: 1528, y: 288 });
  expect((await read()).open).toBe(false);
});
