import { expect, test, type Page } from "./fixtures";
import { admitGuest, openSave, standAt, tapShopkeeper } from "./farm";
import { read } from "./stackacres-api";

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

  await tapMap(page, 1978, 776);
  await arrived(page, "roadside");
  expect(await cityLoaded(page)).toBe(true);
  await standAt(page, "homestead", { x: 752, y: 464 });
  await expect.poll(() => cityLoaded(page)).toBe(false);
});

test("the grocery's front doors lead in from the square and back out onto it", async ({ context, page }) => {
  await admitGuest(context);
  await openSave(page, { hour: 11 });

  await standAt(page, "city", { x: 1568, y: 672 });
  await tapMap(page, 1568, 624);
  await arrived(page, "grocery");

  await tapMap(page, 224, 284);
  await arrived(page, "city");
  const pos = await page.evaluate(() => ({ ...(window as unknown as Handle).__stackacres.scene.pos }));
  expect(Math.abs(pos.x - 1568)).toBeLessThan(32);
  expect(Math.abs(pos.y - 664)).toBeLessThan(32);
});

test("Market hours and the General Store clerk", async ({ context, page }) => {
  await admitGuest(context);
  await openSave(page, { hour: 22 });
  await standAt(page, "city", { x: 1568, y: 672 });
  const sign = page.locator('[data-city-sign="grocery"]');
  await expect(sign).toHaveText("MarketClosed");
  await tapMap(page, 1568, 624);
  await page.waitForTimeout(800);
  await arrived(page, "city");
  await page.evaluate(() => (window as unknown as Handle).__stackacres.scene.setClock(6));
  await expect(sign).toHaveText("MarketEnter");
  await tapMap(page, 1568, 624);
  await arrived(page, "grocery");
  await page.evaluate(() => (window as unknown as Handle).__stackacres.scene.setClock(22));
  await tapMap(page, 224, 284);
  await arrived(page, "city");
  await expect(sign).toHaveText("MarketClosed");
  await standAt(page, "generalstore", { x: 216, y: 136 });
  await tapShopkeeper(page, "nell");
  await expect(page.getByRole("dialog", { name: "General Store" })).toBeVisible();
});

test.describe("mobile city rendering", () => {
  test.use({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 3, hasTouch: true, isMobile: true });

  test("town culls distant walkers and scenery, then restores the canvas on exit", async ({ context, page }) => {
    await admitGuest(context);
    await openSave(page, { hour: 11 });
    const canvas = page.locator(".sa-world-topdown canvas");
    const size = () => canvas.evaluate((c: HTMLCanvasElement) => [c.width, c.height]);
    const farm = await size();
    await standAt(page, "city", { x: 874, y: 648 });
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
    await standAt(page, "city", { x: 1696, y: 328 });
    const sign = (tag: string) => page.locator(`[data-city-sign="${tag}"]`);
    await expect(sign("mall")).toHaveText("Shopping CentreShop");
    await tapMap(page, 1696, 286);
    const store = page.getByRole("dialog", { name: "General Store" });
    await expect(store).toBeVisible();
    await store.getByRole("button", { name: "Close" }).click();
    await tapMap(page, 1792, 286);
    await expect(store).toBeVisible();
    await store.getByRole("button", { name: "Close" }).click();
    await standAt(page, "city", { x: 1416, y: 1136 });
    await expect(sign("icecream")).toHaveText("Ice CreamClosed");
    await standAt(page, "city", { x: 1760, y: 688 });
    await expect(sign("bakery")).toHaveText("BakeryEnter");
    await tapMap(page, 1760, 640);
    const board = page.getByRole("dialog", { name: "The bakery is for sale" });
    await arrived(page, "restaurant");
    await expect(board).toHaveCount(0);
    await tapShopkeeper(page, "marlowe");
    await page.getByRole("button", { name: "Bread and sale" }).click();
    await expect(board).toBeVisible();
    const before = await read(context);
    await board.getByRole("button", { name: "Buy Bread · 40 Gold" }).click();
    await expect(board).toContainText("Added 1 Bread");
    const after = await read(context);
    expect(after.inventory.bread).toBe((before.inventory.bread ?? 0) + 1);
    expect(after.profile.goldBalance).toBe(before.profile.goldBalance - 40);
    await expect(board.getByRole("button", { name: /shift|order|job/i })).toHaveCount(0);
    await board.getByRole("button", { name: "Close" }).click();
    await arrived(page, "restaurant");
    const pin = await page.evaluate(() => {
      const scene = (window as unknown as Handle).__stackacres.scene as TopdownHandle["scene"] & {
        mapPin: () => { area: string; x: number; y: number };
      };
      return scene.mapPin();
    });
    expect(pin).toEqual({ area: "city", x: 1760 / 16, y: 680 / 16 });
  });

  test("the sign opens the market and Cedar Court homes show their purchase status", async ({ context, page }) => {
    await admitGuest(context);
    await openSave(page, { hour: 11 });
    const sign = (tag: string) => page.locator(`[data-city-sign="${tag}"]`);
    const tapSign = async (tag: string) => {
      const bounds = await sign(tag).boundingBox();
      if (!bounds) throw new Error(`No visible sign for ${tag}`);
      await page.touchscreen.tap(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2);
    };
    await standAt(page, "city", { x: 1568, y: 672 });
    await expect(sign("grocery")).toHaveText("MarketEnter");
    await expect(sign("bakery")).toHaveText("BakeryEnter");
    await expect(sign("tailor")).toHaveText("TailorClosed");
    await tapSign("grocery");
    await arrived(page, "grocery");
    await expect(sign("grocery")).toHaveCount(0);
    await standAt(page, "city", { x: 176, y: 648 });
    await expect(sign("home:iris")).toHaveText("Iris's HouseLocked");
    await tapSign("home:iris");
    await expect(page.getByRole("dialog", { name: "Iris's House" })).toBeVisible();
  });
});

test("the city plays the market door and fountain and keeps reduced motion still", async ({ context, page }) => {
  await admitGuest(context);
  await openSave(page, { hour: 11 });
  await standAt(page, "city", { x: 1568, y: 672 });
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
  await standAt(page, "city", { x: 896, y: 652 });
  const first = await read();
  await expect.poll(async () => (await read()).fountain).not.toBe(first.fountain);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect.poll(read).toEqual({ open: false, fountain: first.first, first: first.first });
  await standAt(page, "city", { x: 1568, y: 672 });
  expect((await read()).open).toBe(false);
});
