import { expect, test, type APIRequestContext, type Browser, type BrowserContext, type Page } from "./fixtures";
import { doorOf, enterFarm, grantAccess, propCentre, unlockAdmin } from "./farm";

const BARN_DOOR = doorOf("roadside", "barn");
const LANDSCAPE_PHONE = { width: 844, height: 390 };

interface TopdownHandle {
  scene: {
    clientPointFor: (x: number, y: number) => { x: number; y: number };
    placeFarmer: (area: string, at: { x: number; y: number }) => void;
    setEmpireBuildings: (buildings: import("../../lib/stackacres/empire-buildings").PlacedEmpireBuilding[]) => void;
    isWalking: () => boolean;
    farmerAction: (action: "water" | "harvest" | "plant") => void;
    currentPlace: () => string;
    pos: { x: number; y: number };
    areaName: string;
    player: { x: number; y: number; anims: { currentAnim: { key: string } | null } };
    cameras: { main: { scrollX: number; scrollY: number } };
  };
  game: { events: { on: (event: string, fn: () => void) => void; off: (event: string, fn: () => void) => void } };
}

type Handle = { __stackacres: TopdownHandle };

async function admitFarmer(context: BrowserContext, admin: APIRequestContext) {
  const created = await context.request.post("/api/profile");
  expect(created.ok()).toBe(true);
  const { profile } = (await created.json()) as { profile: { id: string } };
  await grantAccess(admin, profile.id);
}

async function openFarm(browser: Browser): Promise<{ page: Page; errors: string[]; close: () => Promise<void> }> {
  const adminContext = await browser.newContext();
  const farmerContext = await browser.newContext({
    viewport: LANDSCAPE_PHONE,
    hasTouch: true,
    isMobile: true,
    deviceScaleFactor: 3,
  });
  const close = async () => {
    await farmerContext.close();
    await adminContext.close();
  };
  await unlockAdmin(adminContext.request);
  await admitFarmer(farmerContext, adminContext.request);

  const page = await farmerContext.newPage();
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(`pageerror: ${error.message}`));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(`console: ${message.text()}`);
  });
  await page.addInitScript(() => {
    HTMLMediaElement.prototype.play = () => Promise.resolve();
    HTMLMediaElement.prototype.pause = () => {};
    try {
      window.localStorage.setItem("sa-ray-welcomed", "1");
    } catch {
    }
  });

  await enterFarm(page);
  await page.waitForTimeout(2_000);
  for (let attempt = 0; attempt < 6; attempt += 1) {
    const welcome = page.locator(".profile-overlay .sa-cta");
    if ((await welcome.count()) === 0) break;
    await welcome.first().click();
    await page.waitForTimeout(300);
  }
  return { page, errors, close };
}

function reversals(values: number[]): number {
  let heading = 0;
  let turns = 0;
  for (let i = 1; i < values.length; i += 1) {
    const step = values[i] - values[i - 1];
    if (Math.abs(step) < 0.01) continue;
    const way = Math.sign(step);
    if (heading !== 0 && way !== heading) turns += 1;
    heading = way;
  }
  return turns;
}

test("a tap walks the farmer without shaking, and his actions play", async ({ browser }) => {
  const { page, errors, close } = await openFarm(browser);
  try {
    const start = { x: 360, y: 408 };
    await page.evaluate((at) => {
      (window as unknown as Handle).__stackacres.scene.placeFarmer("homestead", at);
    }, start);
    await page.waitForTimeout(300);
    const target = await page.evaluate(
      (at) => (window as unknown as Handle).__stackacres.scene.clientPointFor(at.x, at.y),
      { x: start.x + 80, y: start.y + 20 },
    );

    await page.evaluate(() => {
      const { scene, game } = (window as unknown as Handle).__stackacres;
      const offsets: { x: number; y: number }[] = [];
      (window as unknown as { __offsets: { x: number; y: number }[] }).__offsets = offsets;
      const sample = () => {
        if (!scene.isWalking()) return;
        const cam = scene.cameras.main;
        offsets.push({ x: scene.player.x - cam.scrollX, y: scene.player.y - cam.scrollY });
      };
      game.events.on("postrender", sample);
    });
    await page.touchscreen.tap(target.x, target.y);
    await expect.poll(() => page.evaluate(() => (window as unknown as { __offsets: { x: number }[] }).__offsets.length)).toBeGreaterThan(0);
    await page.waitForFunction(() => !(window as unknown as Handle).__stackacres.scene.isWalking());

    const walk = await page.evaluate(() => ({
      offsets: [...(window as unknown as { __offsets: { x: number; y: number }[] }).__offsets],
      at: (window as unknown as Handle).__stackacres.scene.pos,
    }));
    expect(walk.at.x).toBeGreaterThan(start.x + 40);
    expect(reversals(walk.offsets.map((offset) => offset.x))).toBe(0);
    expect(reversals(walk.offsets.map((offset) => offset.y))).toBe(0);

    for (const [action, anim] of [
      ["water", "water"],
      ["harvest", "harvest"],
      ["plant", "chop"],
    ] as const) {
      const playing = await page.evaluate((a) => {
        const { scene } = (window as unknown as Handle).__stackacres;
        scene.farmerAction(a);
        return scene.player.anims.currentAnim?.key ?? null;
      }, action);
      expect(playing).toMatch(new RegExp(`^${anim}_(up|down|left|right)$`));
      await page.waitForTimeout(1_400);
    }

    expect(errors).toEqual([]);
  } finally {
    await close();
  }
});

test("the thumb stick walks him, stops him when let go, and carries him between areas", async ({ browser }) => {
  const { page, errors, close } = await openFarm(browser);
  try {
    const stick = page.locator(".sa-joystick");
    await expect(stick).toBeVisible();
    const box = (await stick.boundingBox())!;
    const centre = { x: box.x + box.width / 2, y: box.y + box.height / 2 };

    const cdp = await page.context().newCDPSession(page);
    const touch = (type: "touchStart" | "touchMove" | "touchEnd", x = centre.x, y = centre.y) =>
      cdp.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x, y, id: 1 }] });
    const push = async (dx: number, dy: number) => {
      await touch("touchStart");
      for (let i = 1; i <= 5; i++) await touch("touchMove", centre.x + (dx * i) / 5, centre.y + (dy * i) / 5);
    };
    const scene = () =>
      page.evaluate(() => {
        const s = (window as unknown as Handle).__stackacres.scene;
        return { pos: { ...s.pos }, area: s.areaName, walking: s.isWalking(), anim: s.player.anims.currentAnim?.key ?? null };
      });
    const place = () =>
      page.evaluate(() => (window as unknown as Handle).__stackacres.scene.currentPlace());

    const start = { x: 456, y: 408 };
    await page.evaluate((at) => (window as unknown as Handle).__stackacres.scene.placeFarmer("homestead", at), start);
    await page.waitForTimeout(300);
    await push(50, 0);
    await page.waitForTimeout(700);
    const pushing = await scene();
    expect(pushing.walking).toBe(true);
    expect(pushing.anim).toBe("walk_right");
    expect(pushing.pos.x).toBeGreaterThan(start.x + 12);
    expect(pushing.pos.y).toBeCloseTo(start.y, 1);
    await page.screenshot({ path: test.info().outputPath("stick-held.png") });

    await touch("touchEnd");
    await page.waitForTimeout(150);
    const stopped = await scene();
    expect(stopped.walking).toBe(false);
    await page.waitForTimeout(300);
    expect((await scene()).pos).toEqual(stopped.pos);

    await page.evaluate(() => (window as unknown as Handle).__stackacres.scene.placeFarmer("homestead", { x: 472, y: 552 }));
    await page.waitForTimeout(200);
    await push(0, 50);
    await expect.poll(async () => {
      const current = await place();
      return current;
    }, { timeout: 5_000 }).toBe("cropfields");
    expect((await scene()).area).toBe("homestead");
    await touch("touchEnd");

    await page.evaluate(() => (window as unknown as Handle).__stackacres.scene.placeFarmer("homestead", { x: 208, y: 536 }));
    await page.waitForTimeout(200);
    await push(0, 50);
    await expect.poll(async () => await place(), { timeout: 5_000 }).toBe("farmstead");
    expect((await scene()).area).toBe("homestead");
    await touch("touchEnd");

    expect(errors).toEqual([]);
  } finally {
    await close();
  }
});

test("the roadside shop and a player-built Workshop open their menus inside", async ({ browser }) => {
  const { page, errors, close } = await openFarm(browser);
  try {
    const scene = () =>
      page.evaluate(() => {
        const s = (window as unknown as Handle).__stackacres.scene;
        return { pos: { ...s.pos }, area: s.areaName, walking: s.isWalking() };
      });
    const tapMap = async (x: number, y: number) => {
      const at = await page.evaluate((p) => (window as unknown as Handle).__stackacres.scene.clientPointFor(p.x, p.y), { x, y });
      await page.touchscreen.tap(at.x, at.y);
    };

    await page.evaluate((at) => (window as unknown as Handle).__stackacres.scene.placeFarmer("roadside", at), { x: BARN_DOOR.x + 32, y: BARN_DOOR.y + 44 });
    await page.waitForTimeout(300);
    await page.evaluate(() => {
      const w = window as unknown as { __veil: number[]; __stackacres: { scene: { children: { list: { texture?: { key: string }; alpha: number }[] } } } };
      w.__veil = [];
      const sample = () => {
        const veil = w.__stackacres.scene.children.list.find((c) => c.texture?.key === "travel-grab");
        if (veil) w.__veil.push(veil.alpha);
        requestAnimationFrame(sample);
      };
      requestAnimationFrame(sample);
    });
    await tapMap(BARN_DOOR.x, BARN_DOOR.y);
    await expect.poll(async () => (await scene()).area, { timeout: 15_000 }).toBe("barn");
    await expect(page.locator(".sa-place-tag")).toHaveText("Ray's Shop");
    await page.screenshot({ path: test.info().outputPath("barn-name-tag.png") });
    await page.waitForTimeout(600);
    const veil = await page.evaluate(() => (window as unknown as { __veil: number[] }).__veil);
    expect(veil.length).toBeGreaterThan(2);
    expect(veil.some((a) => a > 0.05 && a < 0.95)).toBe(true);
    expect(veil[veil.length - 1]).toBeLessThan(0.3);
    await page.screenshot({ path: test.info().outputPath("inside-barn.png") });
    await tapMap(propCentre("barn", "barn").x, propCentre("barn", "barn").y);
    await expect(page.getByRole("dialog", { name: "Ray's Shop" })).toBeVisible({ timeout: 15_000 });
    await page.getByRole("dialog", { name: "Ray's Shop" }).getByRole("button", { name: "Close" }).click();

    await tapMap(208, 160);
    await expect.poll(async () => (await scene()).walking, { timeout: 15_000 }).toBe(false);
    await page.waitForTimeout(300);
    await tapMap(208, 204);
    await expect.poll(async () => (await scene()).area, { timeout: 15_000 }).toBe("roadside");
    expect(Math.abs((await scene()).pos.x - BARN_DOOR.x)).toBeLessThan(24);

    await page.evaluate(async () => {
      const world = (window as unknown as Handle).__stackacres.scene;
      await world.placeFarmer("homestead", { x: 680, y: 248 });
      world.setEmpireBuildings([{ id: "workshop", kind: "woodshed", area: "homestead", tx: 40, ty: 12 }]);
    });
    await page.waitForTimeout(300);
    await tapMap(680, 224);
    await expect.poll(async () => (await scene()).area, { timeout: 15_000 }).toBe("workshop");
    await page.waitForTimeout(600);
    await page.screenshot({ path: test.info().outputPath("inside-workshop.png") });
    await tapMap(propCentre("workshop", "workshop").x, propCentre("workshop", "workshop").y);
    await expect(page.locator(".sa-workshop")).toBeVisible({ timeout: 15_000 });

    expect(errors).toEqual([]);
  } finally {
    await close();
  }
});

test("the house is walked into as a room that floats whole on screen, and its kitchen opens inside", async ({ browser }) => {
  const { page, errors, close } = await openFarm(browser);
  try {
    const scene = () =>
      page.evaluate(() => {
        const s = (window as unknown as Handle).__stackacres.scene;
        const cam = (s as unknown as { cameras: { main: { zoom: number; worldView: { width: number; height: number } } } }).cameras.main;
        return { pos: { ...s.pos }, area: s.areaName, walking: s.isWalking(), zoom: cam.zoom, view: { w: cam.worldView.width, h: cam.worldView.height } };
      });
    const tapMap = async (x: number, y: number) => {
      const at = await page.evaluate((p) => (window as unknown as Handle).__stackacres.scene.clientPointFor(p.x, p.y), { x, y });
      await page.touchscreen.tap(at.x, at.y);
    };

    await page.evaluate(() => (window as unknown as Handle).__stackacres.scene.placeFarmer("homestead", { x: 305, y: 372 }));
    await page.waitForTimeout(1500);
    await tapMap(300, 300);
    await expect.poll(async () => (await scene()).area, { timeout: 15_000 }).toBe("farmhouse");
    await page.waitForTimeout(700);
    await page.screenshot({ path: test.info().outputPath("inside-house.png") });

    const inside = await scene();
    expect(Number.isInteger(inside.zoom)).toBe(true);
    expect(inside.view.w).toBeGreaterThanOrEqual(320);
    expect(inside.view.h).toBeGreaterThanOrEqual(176);

    await tapMap(104, 38);
    await expect(page.getByRole("dialog", { name: "Your house" })).toBeVisible({ timeout: 15_000 });
    await page.getByRole("dialog", { name: "Your house" }).getByRole("button", { name: "Close" }).click();

    await tapMap(256, 44);
    await expect(page.getByText("Not sleepy yet.", { exact: false })).toBeVisible({ timeout: 15_000 });

    await tapMap(160, 150);
    await expect.poll(async () => (await scene()).walking, { timeout: 15_000 }).toBe(false);
    await page.waitForTimeout(300);
    await tapMap(160, 172);
    await expect.poll(async () => (await scene()).area, { timeout: 15_000 }).toBe("homestead");
    expect((await scene()).pos.y).toBeGreaterThan(160);

    expect(errors).toEqual([]);
  } finally {
    await close();
  }
});
