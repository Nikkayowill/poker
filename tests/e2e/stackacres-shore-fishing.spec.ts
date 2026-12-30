import { admitGuest, openSave, standAt, worldPoint } from "./farm";
import { expect, test, type Page, type Response } from "./fixtures";

type Point = { x: number; y: number };
type Handle = {
  __stackacres: {
    scene: {
      areaName: string;
      pos: Point;
      grid: { blocked: Set<string>; tile: number };
      waterTiles: Set<string>;
      nearWater: boolean;
      fishingGear: string | null;
      cast: { phase: string; gear: string; side: string } | null;
      isWalking(): boolean;
      sys: { isVisible(): boolean };
    };
  };
};

// The farm helper places us on an accessible bank. Read the scene for movement
// and animation only. All fishing input comes through the player controls.
function read(page: Page) {
  return page.evaluate(() => {
    const { scene } = (window as unknown as Handle).__stackacres;
    const { pos, grid, cast } = scene;
    const tile = [Math.floor(pos.x / grid.tile), Math.floor(pos.y / grid.tile)].join(",");
    return {
      area: scene.areaName, pos: { x: pos.x, y: pos.y }, walking: scene.isWalking(),
      dry: !grid.blocked.has(tile) && !scene.waterTiles.has(tile), near: scene.nearWater,
      phase: cast?.phase ?? null, gear: cast?.gear ?? scene.fishingGear, side: cast?.side,
      fighting: cast?.phase === "tension" && !scene.sys.isVisible(),
    };
  });
}

const fishing = (page: Page) => page.getByRole("region", { name: "Fishing", exact: true });
const bitePath = "/api/stackacres/bite";

async function checkBite(response: Response, water: "lake" | "harbour") {
  expect(response.ok()).toBe(true);
  expect(response.request().postDataJSON()).toMatchObject({ water, castId: expect.any(String) });
  expect((await response.json()).bite.species).toBeTruthy();
}

test.describe("water taps on a landscape phone", () => {
  test.use({ viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1 });

  for (const bank of [
    // The small southern pond, the river above the market and the Far Field bend.
    { area: "homestead", pos: { x: 808, y: 760 }, tap: { x: 808, y: 744 }, side: "up", water: "lake" },
    { area: "city", pos: { x: 488, y: 248 }, tap: { x: 504, y: 248 }, side: "right", water: "harbour" },
    { area: "empire", pos: { x: 696, y: 376 }, tap: { x: 680, y: 376 }, side: "left", water: "lake" },
  ] as const) {
    test(`${bank.area} opens the rod here, casts into ${bank.water} and reels in without walking`, async ({ context, page }) => {
      await admitGuest(context);
      await openSave(page, { hour: 11 });
      await standAt(page, bank.area, bank.pos);
      const here = { area: bank.area, pos: bank.pos, walking: false, dry: true };
      await expect.poll(() => read(page)).toMatchObject({ ...here, phase: null, near: true });
      const point = await worldPoint(page, bank.tap);
      await page.touchscreen.tap(point.x, point.y);
      const aim = fishing(page);
      await aim.getByRole("button", { name: "Fishing kit" }).tap();
      const kit = page.getByRole("dialog", { name: "Fishing kit" });
      await expect(kit).toContainText(bank.water === "lake" ? "Inland bank" : "City bank");
      await expect(kit.getByRole("button", { name: "Rod", exact: true })).toHaveAttribute("aria-pressed", "true");
      await kit.getByRole("button", { name: "Done" }).tap();
      expect(await read(page)).toMatchObject({ ...here, phase: "aim", side: bank.side, gear: "rod" });
      await page.screenshot({ path: test.info().outputPath(`phone-${bank.area}.png`) });

      // Reel in when the float lands, without waiting for the server or a random bite delay.
      const [bite] = await Promise.all([
        page.waitForResponse(bitePath),
        page.waitForRequest(bitePath).then(() => page.touchscreen.tap(point.x, point.y)),
        aim.getByRole("button", { name: "Hold to cast" }).tap(),
      ]);
      await checkBite(bite, bank.water);
      await expect.poll(() => read(page)).toMatchObject({ ...here, phase: null });
      await expect(aim).toBeHidden();

      if (bank.area === "city") {
        // Two tiles inland. The ordinary interaction radius would stop short of a legal stance.
        await standAt(page, "city", { x: 456, y: 248 });
        const water = await worldPoint(page, bank.tap);
        await page.touchscreen.tap(water.x, water.y);
        await expect(aim).toBeVisible();
        const arrived = await read(page);
        expect(arrived).toMatchObject({ area: "city", dry: true, walking: false, phase: "aim", side: "right" });
        expect(Math.hypot(arrived.pos.x - bank.pos.x, arrived.pos.y - bank.pos.y)).toBeLessThan(1);
        await aim.getByRole("button", { name: "Back", exact: true }).tap();
      }
    });
  }
});

test("the City pier keeps its default but a water click can aim the other way without walking", async ({ context, page }) => {
  await admitGuest(context);
  await openSave(page);
  const pos = { x: 792, y: 920 };
  await standAt(page, "city", pos);
  const aim = fishing(page);
  // This stance is within reach of the east anchor and has a legal west lane.
  for (const [x, side] of [[812, "right"], [680, "left"]] as const) {
    const point = await worldPoint(page, { x, y: pos.y });
    await page.mouse.click(point.x, point.y);
    await expect(aim).toBeVisible();
    expect(await read(page)).toMatchObject({ pos, walking: false, phase: "aim", gear: "rod", side });
    await aim.getByRole("button", { name: "Back", exact: true }).click();
    await expect(aim).toBeHidden();
  }
});

test("City keyboard net turns at the river, cancels, then retries a real miss on the same bank", async ({ context, page }) => {
  await admitGuest(context);
  await openSave(page, { hour: 11 });
  const pos = { x: 648, y: 296 }; // Dry corner with open water to both north and west.
  await standAt(page, "city", pos);
  const here = { area: "city", pos, dry: true, walking: false, near: true };
  await expect.poll(() => read(page)).toMatchObject(here);
  const requests: string[] = [];
  page.on("request", (request) => {
    if (request.url().endsWith(bitePath)) requests.push("bite");
    if (request.url().endsWith("/api/stackacres/actions") && request.postDataJSON()?.action === "catch-fish") requests.push("catch");
  });
  await page.keyboard.press("Digit9");
  await expect.poll(() => read(page)).toMatchObject({ ...here, gear: "net" });
  await page.keyboard.press("KeyE");
  const aim = fishing(page);
  await expect(aim).toBeVisible();
  await page.keyboard.press("KeyW");
  await expect(aim.getByRole("status")).toContainText("North");
  await page.keyboard.press("KeyA");
  await expect(aim.getByRole("status")).toContainText("West");
  await page.screenshot({ path: test.info().outputPath("desktop-city-net.png") });
  await page.keyboard.press("Escape");
  await expect(aim).toBeHidden();
  expect(await read(page)).toMatchObject({ ...here, phase: null });
  expect(requests).toEqual([]);

  await page.keyboard.press("KeyE");
  await expect(aim).toBeVisible();
  await page.keyboard.press("KeyA");
  await expect(aim.getByRole("status")).toContainText("West");
  await page.keyboard.down("KeyE");
  await expect(page.locator(".sa-cast-meter.is-charging")).toBeVisible();
  const [bite] = await Promise.all([page.waitForResponse(bitePath), page.keyboard.up("KeyE")]);
  await checkBite(bite, "harbour");
  // The first fight waits for input. Leave it through the normal Escape control.
  await expect.poll(() => read(page), { timeout: 30_000 }).toMatchObject({ ...here, fighting: true, gear: "net", side: "left" });
  await page.keyboard.press("Escape");
  const result = page.getByRole("region", { name: "Fishing result" });
  await expect(result.getByRole("button", { name: "Done" })).toBeVisible();
  await result.getByRole("button", { name: "Try again" }).click();
  await expect(aim).toBeVisible();
  expect(await read(page)).toMatchObject({ ...here, phase: "aim", gear: "net" });
  await aim.getByRole("button", { name: "Back", exact: true }).click();
  await expect(aim).toBeHidden();
  expect(requests).toEqual(["bite"]);
});
