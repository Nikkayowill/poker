import { expect, test, type Page, type Locator } from "@playwright/test";
import { doorOf, grassRun, propCentre, unlockAdmin } from "./farm";
import { findPath, tilePath, type Grid } from "@/lib/stackacres-td/movement";
import { STACKACRES_DAY_MS, STACKACRES_HOUR_MS, gameHourAt } from "@/lib/stackacres/clock";

type FarmPage = Window & { __stackacres: { scene: {
  areaName: string; pos: { x: number; y: number };
  clientPointFor(x: number, y: number): { x: number; y: number };
  grid: Grid;
  area: { exits: { x: number; y: number; w: number; h: number; to: string }[] };
  npcSprites: Map<string, { sprite: { x: number; y: number } }>;
} } };
const keyCodes: Record<string, number> = { ArrowLeft: 37, ArrowUp: 38, ArrowRight: 39, ArrowDown: 40 };
const location = (page: Page) => page.evaluate(() => {
  const { areaName, pos } = (window as unknown as FarmPage).__stackacres.scene;
  return { area: areaName, ...pos };
});

async function press(control: Locator) {
  const touch = await control.page().evaluate(() => navigator.maxTouchPoints > 0);
  if (touch) await control.tap({ timeout: 30_000 });
  else await control.click({ timeout: 30_000 });
}

async function tapWorld(page: Page, at: { x: number; y: number }) {
  const point = await page.evaluate((at) => (window as unknown as FarmPage).__stackacres.scene.clientPointFor(at.x, at.y), at);
  if (await page.evaluate(() => navigator.maxTouchPoints > 0)) await page.touchscreen.tap(point.x, point.y);
  else await page.mouse.click(point.x, point.y);
}

async function workBed(page: Page, bed: { x: number; y: number }) {
  if (await page.evaluate(() => navigator.maxTouchPoints > 0)) {
    const use = page.locator(".sa-use-key");
    await expect(use).not.toHaveClass(/is-away/);
    await press(use);
  } else await tapWorld(page, bed);
}

async function approachBed(page: Page, bed: { x: number; y: number }) {
  await walk(page, { x: bed.x, y: bed.y - 32 });
  await walk(page, { x: bed.x, y: bed.y - 16 });
}

/** Read the walkable map, then walk it with ordinary keys or the phone's thumb stick. */
async function walk(page: Page, to: { x: number; y: number }, nextArea?: string) {
  await page.waitForFunction(() => Boolean((window as unknown as FarmPage).__stackacres), null, { timeout: 60_000 });
  const start = await location(page);
  const data = await page.evaluate(() => {
    const scene = (window as unknown as FarmPage).__stackacres.scene;
    const grid = scene.grid;
    return { ...grid, blocked: [...grid.blocked], exits: scene.area.exits, touch: navigator.maxTouchPoints > 0 };
  });
  const grid = { ...data, blocked: new Set(data.blocked) };
  // Walk around other doorways rather than taking an accidental shortcut through an interior.
  for (const exit of data.exits.filter((exit) => exit.to !== nextArea)) {
    for (let x = Math.floor(exit.x / 16); x <= Math.floor((exit.x + exit.w - 1) / 16); x++) {
      for (let y = Math.floor(exit.y / 16); y <= Math.floor((exit.y + exit.h - 1) / 16); y++) grid.blocked.add(`${x},${y}`);
    }
  }
  const nearest = findPath(grid, start, to).at(-1) ?? start;
  const tiles = tilePath(grid, [Math.floor(start.x / 16), Math.floor(start.y / 16)], [Math.floor(nearest.x / 16), Math.floor(nearest.y / 16)]) ?? [];
  const points = tiles.filter((p, i) => {
    const before = i === 0 ? [Math.floor(start.x / 16), Math.floor(start.y / 16)] : tiles[i - 1];
    const after = tiles[i + 1];
    return !after || p[0] - before[0] !== after[0] - p[0] || p[1] - before[1] !== after[1] - p[1];
  }).map(([x, y]) => ({ x: x * 16 + 8, y: y * 16 + 8 }));
  if (!points.length) points.push(nearest);
  else points[points.length - 1] = nearest;
  const cdp = await page.context().newCDPSession(page);
  try {
    for (const point of points) {
      for (let step = 0; step < 80; step++) {
        const from = await location(page);
        if (nextArea && from.area === nextArea) return;
        expect(from.area, "walking should not enter an unrelated building").toBe(start.area);
        const dx = point.x - from.x, dy = point.y - from.y;
        if (Math.hypot(dx, dy) < 6 && !(nextArea && point === points.at(-1))) break;
        const ms = Math.max(40, Math.min(250, Math.hypot(dx, dy) / 72 * 800));
        if (data.touch) {
          const box = await page.locator(".sa-joystick").boundingBox();
          if (!box) throw new Error("The phone movement stick is missing");
          const distance = Math.hypot(dx, dy);
          await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{
            x: box.x + box.width / 2 + dx / distance * 30,
            y: box.y + box.height / 2 + dy / distance * 30,
          }] });
          await new Promise((resolve) => setTimeout(resolve, ms));
          await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
        } else {
          const keys = [Math.abs(dx) > 2 ? dx > 0 ? "ArrowRight" : "ArrowLeft" : null,
            Math.abs(dy) > 2 ? dy > 0 ? "ArrowDown" : "ArrowUp" : null].filter((key): key is string => Boolean(key));
          await Promise.all(keys.map((key) => cdp.send("Input.dispatchKeyEvent", { type: "keyDown", key, code: key, windowsVirtualKeyCode: keyCodes[key] })));
          await new Promise((resolve) => setTimeout(resolve, ms));
          await Promise.all(keys.map((key) => cdp.send("Input.dispatchKeyEvent", { type: "keyUp", key, code: key, windowsVirtualKeyCode: keyCodes[key] })));
        }
      }
    }
    if (nextArea) await expect.poll(async () => (await location(page)).area).toBe(nextArea);
    else expect(Math.hypot((await location(page)).x - nearest.x, (await location(page)).y - nearest.y)).toBeLessThan(20);
  } finally {
    await cdp.detach();
    // Let the follow camera settle before converting a subsequent world tap.
    await page.waitForTimeout(350);
  }
}

for (const device of [
  { name: "desktop", viewport: { width: 1440, height: 900 }, hasTouch: false, isMobile: false },
  { name: "phone", viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true },
]) {
  test(`a fresh ${device.name} farm completes the first growing and trading day using ordinary funds`, async ({ browser }, info) => {
    test.setTimeout(420_000);
    const context = await browser.newContext(device);
    try {
      const created = await context.request.post("/api/profile");
      const { profile } = await created.json();
      expect(profile.goldBalance).toBe(2000);
      // Free launch access is used. No access grants, resources, Gold or teleports.
      const page = await context.newPage();
      await page.goto("/games/stackacres?firstrun=1&farmer=1");
      await press(page.getByRole("button", { name: "Play", exact: true }));
      await press(page.getByRole("button", { name: "Open farm save 1" }));
      await press(page.getByRole("button", { name: "Start farming", exact: true }));
      const finishTour = async () => {
        const tour = page.locator(".driver-popover");
        // The tour loads asynchronously after the world and character creator.
        await tour.waitFor({ state: "visible", timeout: 5000 }).catch(() => undefined);
        if (!await tour.isVisible()) return;
        for (const title of ["Use button and kit key", "Tap to work the land", "One shared balance"]) {
          await expect(tour.locator(".driver-popover-title")).toHaveText(title);
          await press(tour.getByRole("button", { name: /Next|Done/i }));
        }
        await expect(page.locator("body")).not.toHaveClass(/driver-active/);
      };
      await finishTour();
      const view = async () => (await (await context.request.get("/api/stackacres")).json());
      await expect.poll(async () => (await view()).seedStock.radish).toBe(3);
      await expect(page.locator(".sa-play-screen")).toHaveCount(0);
      await page.waitForFunction(() => Boolean((window as unknown as FarmPage).__stackacres), null, { timeout: 60_000 });
      await page.screenshot({ path: info.outputPath("first-morning.png") });
      const [tile] = grassRun(1, { tx: 24, ty: 25 });
      const bed = { x: tile.tx * 16 + 8, y: tile.ty * 16 + 8 };
      await approachBed(page, bed);
      await workBed(page, bed);
      await expect.poll(async () => (await view()).soilTiles.length).toBeGreaterThan(0);
      await workBed(page, bed);
      const wheel = page.getByRole("group", { name: "Seeds", exact: true });
      if (await wheel.isVisible()) {
        await press(wheel.getByRole("radio", { name: /Radish/ }));
        await workBed(page, bed);
      }
      await expect.poll(async () => (await view()).units.filter((unit: { stock: string }) => unit.stock === "radish").length).toBe(1);
      await workBed(page, bed);
      await expect.poll(async () => (await view()).units[0].isWatered).toBe(true);

      // Only time is accelerated. Growing, walking, sleep and all economic actions use the UI.
      await unlockAdmin(context.request);
      const cookies = (await context.cookies()).filter((cookie) => cookie.path === "/api/admin");
      await context.addCookies(cookies.map((cookie) => ({ ...cookie, path: "/api/dev" })));
      const { clock } = await view();
      const ahead = (19 - gameHourAt(clock.serverNowMs, clock.offsetMs)) * STACKACRES_HOUR_MS;
      expect((await context.request.post("/api/dev/chrono-delorean", { data: {
        op: "advance", deltaMs: Math.round(ahead > 0 ? ahead : ahead + STACKACRES_DAY_MS),
      } })).ok()).toBe(true);
      await page.goto("/games/stackacres");
      await press(page.getByRole("button", { name: "Play", exact: true }));
      await press(page.getByRole("button", { name: "Open farm save 1" }));
      await expect(page.locator(".sa-play-screen")).toHaveCount(0);
      await page.waitForFunction(() => Boolean((window as unknown as FarmPage).__stackacres), null, { timeout: 60_000 });
      await finishTour();
      await walk(page, { x: 305, y: 368 });
      await page.waitForTimeout(500);
      await tapWorld(page, doorOf("homestead", "farmhouse"));
      await expect.poll(async () => (await location(page)).area).toBe("farmhouse");
      await walk(page, { x: 264, y: 84 });
      await tapWorld(page, { x: 256, y: 54 });
      await press(page.getByRole("dialog", { name: "Go to sleep?" }).getByRole("button", { name: "Sleep", exact: true }));
      await press(page.getByRole("button", { name: "Wake up", exact: true }));
      await walk(page, { x: 160, y: 174 }, "homestead");
      await expect.poll(async () => (await location(page)).area).toBe("homestead");
      await approachBed(page, bed);
      await workBed(page, bed);
      await expect.poll(async () => (await view()).inventory.radish ?? 0).toBeGreaterThan(0);

      await walk(page, { x: 4, y: 604 }, "roadside");
      await walk(page, { x: 4, y: 152 }, "city");
      const shopDoor = doorOf("city", "generalstore");
      await walk(page, { x: shopDoor.x, y: shopDoor.y + 64 });
      await tapWorld(page, shopDoor);
      await expect.poll(async () => (await location(page)).area).toBe("generalstore");
      const shopCounter = propCentre("generalstore", "generalstore-counter");
      await walk(page, { x: shopCounter.x, y: shopCounter.y + 40 });
      await tapWorld(page, shopCounter);
      const buyer = page.getByRole("dialog", { name: "General Store" });
      await expect(buyer).toBeVisible();
      const before = await view();
      await press(buyer.locator(".sa-stock-card", { hasText: "Radish" }).getByRole("button", { name: /Sell/ }).first());
      await expect.poll(async () => (await view()).profile.goldBalance).toBeGreaterThan(before.profile.goldBalance);
      await page.screenshot({ path: info.outputPath("first-sale.png") });
      await press(buyer.getByRole("button", { name: "Close", exact: true }));
      const shopExit = doorOf("generalstore", "city");
      await walk(page, { x: shopExit.x, y: shopExit.y + 30 }, "city");
      const stall = { x: 480, y: 620 };
      await walk(page, stall);
      const cora = await page.evaluate(() => {
        const sprite = (window as unknown as FarmPage).__stackacres.scene.npcSprites.get("cora")!.sprite;
        return { x: sprite.x, y: sprite.y };
      });
      const counter = ["stall:1", "stall:2", "stall:3"].map((tag) => propCentre("city", tag))
        .sort((a, b) => Math.hypot(b.x - cora.x, b.y - cora.y) - Math.hypot(a.x - cora.x, a.y - cora.y))[0];
      await walk(page, { x: counter.x, y: counter.y + 30 });
      await tapWorld(page, counter);
      const seller = page.getByRole("dialog", { name: "Seed seller" });
      await expect(seller).toBeVisible();
      const beforeSeeds = await view();
      await press(seller.locator(".sa-stock-card", { hasText: "Wheat" }).getByRole("button", { name: /Buy/ }).first());
      await expect.poll(async () => (await view()).seedStock.wheat ?? 0).toBeGreaterThan(beforeSeeds.seedStock.wheat ?? 0);
      expect((await view()).profile.goldBalance).toBeLessThan(beforeSeeds.profile.goldBalance);
      const saved = await view();
      await page.goto("/games/stackacres");
      await press(page.getByRole("button", { name: "Play", exact: true }));
      await press(page.getByRole("button", { name: "Open farm save 1" }));
      await expect(page.locator(".sa-play-screen")).toHaveCount(0);
      await page.waitForFunction(() => Boolean((window as unknown as FarmPage).__stackacres), null, { timeout: 60_000 });
      expect((await view()).profile.goldBalance).toBe(saved.profile.goldBalance);
      expect((await view()).inventory).toEqual(saved.inventory);
    } finally { await context.close(); }
  });
}
