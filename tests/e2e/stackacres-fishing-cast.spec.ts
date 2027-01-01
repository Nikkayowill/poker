import { expect, test, type APIRequestContext, type Browser, type BrowserContext, type Page } from "./fixtures";
import { fishFrame } from "../../lib/stackacres-td/fish-catch";
import { enterFarm, grantAccess, unlockAdmin } from "./farm";

const LANDSCAPE_PHONE = { width: 844, height: 390 };
const GAUGE_SCENE_KEY = "stackacres-fishing";

const DOCK = { x: 400, y: 92 };
const MOORING_POST_X = 387;
const NEAR_DOCK = { x: 400, y: 120 };

interface TopdownHandle {
  scene: {
    clientPointFor: (x: number, y: number) => { x: number; y: number };
    placeFarmer: (area: string, at: { x: number; y: number }) => void;
    isWalking: () => boolean;
    endFishingCast: (outcome: "landed" | "escaped") => void;
    revealCatch: (fish: { species: string; noun: string } | null) => void;
    setUseHeld: (down: boolean) => void;
    pos: { x: number; y: number };
    facing: string;
    cast: {
      phase: string;
      side: string;
      power: number;
      bobber: { x: number; y: number; texture: { key: string }; scaleX: number };
      gear: string;
      depth: string;
      line: { points: { x: number; y: number }[] } | null;
      fish: { x: number; y: number; frame: { name: string | number } } | null;
    } | null;
    player: { anims: { currentAnim: { key: string } | null }; frame: { name: string } };
  };
  game: {
    scene: {
      getScene: (key: string) => { giveUp: () => void } | null;
      isActive: (key: string) => boolean;
    };
  };
}

type Handle = { __stackacres: TopdownHandle };

const read = (page: Page) =>
  page.evaluate(() => {
    const { scene, game } = (window as unknown as Handle).__stackacres;
    return {
      phase: scene.cast?.phase ?? null,
      side: scene.cast?.side ?? null,
      facing: scene.facing,
      anim: scene.player.anims.currentAnim?.key ?? null,
      frame: scene.player.frame.name,
      pos: { ...scene.pos },
      walking: scene.isWalking(),
      gauge: game.scene.isActive("stackacres-fishing"),
    };
  });

async function admitFarmer(context: BrowserContext, admin: APIRequestContext) {
  const created = await context.request.post("/api/profile");
  expect(created.ok()).toBe(true);
  const { profile } = (await created.json()) as { profile: { id: string } };
  await grantAccess(admin, profile.id);
}

/** A phone's own screen density, for the tests that check where things are drawn. */
const PHONE_DENSITY = 3;
/**
 * For the tests that wait on a bite or play a fight through. Those are about timing, not pixels, and the game's
 * clock only keeps real time above five frames a second. A machine with no graphics card draws a 3x phone screen
 * slower than that once the float is out, the bite never comes inside the wait, and the test fails for a reason
 * that has nothing to do with fishing.
 */
const PLAIN_DENSITY = 1;

async function openFarm(browser: Browser, density = PHONE_DENSITY): Promise<{ page: Page; errors: string[]; close: () => Promise<void> }> {
  const adminContext = await browser.newContext();
  const farmerContext = await browser.newContext({
    viewport: LANDSCAPE_PHONE,
    hasTouch: true,
    isMobile: true,
    deviceScaleFactor: density,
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

async function aimFromDock(page: Page) {
  await page.evaluate((at) => (window as unknown as Handle).__stackacres.scene.placeFarmer("homestead", at), NEAR_DOCK);
  await page.waitForTimeout(300);
  const target = await page.evaluate(
    (at) => (window as unknown as Handle).__stackacres.scene.clientPointFor(at.x, at.y),
    DOCK,
  );
  await page.touchscreen.tap(target.x, target.y);
  await page.waitForFunction(() => (window as unknown as Handle).__stackacres.scene.cast?.phase === "aim", null, { timeout: 15_000 });
}

async function castFromDock(page: Page, holdMs = 600, net = false) {
  await aimFromDock(page);
  if (net) {
    const panel = page.locator(".sa-cast-gear");
    await panel.getByRole("button", { name: "Fishing kit" }).tap();
    await panel.getByRole("button", { name: "Cast net" }).click();
    await panel.getByRole("button", { name: "Bottom" }).click();
    await expect(panel.getByRole("button", { name: "Cast net" })).toHaveAttribute("aria-pressed", "true");
    const box = await panel.getByRole("dialog", { name: "Fishing kit" }).boundingBox();
    await panel.getByRole("button", { name: "Done" }).tap();
    expect(box!.x).toBeGreaterThanOrEqual(0);
    expect(box!.x + box!.width).toBeLessThanOrEqual(LANDSCAPE_PHONE.width);
  }
  await page.evaluate((minimumMs) => new Promise<void>((resolve) => {
    const scene = (window as unknown as Handle).__stackacres.scene as unknown as {
      cast: { chargeFrom: number | null } | null;
      time: { now: number };
      setUseHeld: (down: boolean) => void;
    };
    scene.setUseHeld(true);
    const release = () => {
      if (!scene.cast || scene.cast.chargeFrom == null) {
        resolve();
        return;
      }
      if (scene.time.now - scene.cast.chargeFrom >= minimumMs) {
        scene.setUseHeld(false);
        resolve();
        return;
      }
      requestAnimationFrame(release);
    };
    requestAnimationFrame(release);
  }), holdMs);
}

test("a fuller power bar throws the float farther, on a line from the rod", async ({ browser }) => {
  const { page, errors, close } = await openFarm(browser);
  try {
    const landed = async (holdMs: number) => {
      await castFromDock(page, holdMs);
      await page.waitForFunction(() => (window as unknown as Handle).__stackacres.scene.cast?.phase === "nibble", null, {
        timeout: 10_000,
      });
      const cast = await page.evaluate(() => {
        const { scene } = (window as unknown as Handle).__stackacres;
        return { power: scene.cast!.power, y: scene.cast!.bobber.y, stand: scene.pos.y, line: scene.cast!.line?.points.length ?? 0 };
      });
      await page.evaluate(() => (window as unknown as Handle).__stackacres.scene.setUseHeld(true));
      await page.evaluate(() => (window as unknown as Handle).__stackacres.scene.setUseHeld(false));
      await page.waitForFunction(() => (window as unknown as Handle).__stackacres.scene.cast === null, null, { timeout: 10_000 });
      return cast;
    };
    const short = await landed(150);
    const long = await landed(900);
    expect(long.power).toBeGreaterThan(short.power);
    expect(short.stand - short.y).toBeGreaterThan(0);
    expect(long.stand - long.y).toBeGreaterThan(short.stand - short.y + 20);
    expect(long.line).toBeGreaterThan(2);
    expect(errors).toEqual([]);
  } finally {
    await close();
  }
});

test("a tap on the dock casts north, waits for a bite, and opens the gauge", async ({ browser }) => {
  const { page, errors, close } = await openFarm(browser, PLAIN_DENSITY);
  try {
    await castFromDock(page);

    const swinging = await read(page);
    expect(swinging.phase).toBe("cast");
    expect(swinging.side).toBe("up");
    expect(swinging.facing).toBe("up");
    expect(swinging.anim).toBe("cast_up");
    expect(swinging.pos.x).toBeGreaterThan(MOORING_POST_X);

    await page.waitForFunction(() => (window as unknown as Handle).__stackacres.scene.cast?.phase === "nibble", null, {
      timeout: 10_000,
    });
    const waiting = await read(page);
    expect(waiting.walking).toBe(false);
    expect(waiting.anim).toBe("nibble_up");

    await page.waitForFunction(() => (window as unknown as Handle).__stackacres.scene.cast?.phase === "tension", null, {
      timeout: 15_000,
    });
    const fighting = await read(page);
    expect(fighting.anim).toBe("tension_up");
    await expect.poll(() => page.evaluate((key) => (window as unknown as Handle).__stackacres.game.scene.isActive(key), GAUGE_SCENE_KEY)).toBe(true);

    await expect(page.locator(".sa-joystick")).toHaveClass(/is-away/);
    await expect(page.locator(".sa-use-key")).toHaveClass(/is-away/);

    await page.evaluate((key) => (window as unknown as Handle).__stackacres.game.scene.getScene(key)?.giveUp(), GAUGE_SCENE_KEY);
    await page.waitForFunction(() => (window as unknown as Handle).__stackacres.scene.cast === null, null, { timeout: 15_000 });
    await expect(page.locator(".sa-joystick")).not.toHaveClass(/is-away/);

    expect(errors).toEqual([]);
  } finally {
    await close();
  }
});

test("a landed fish jumps into his hands and is held up, losing one snaps the rod back, and both give him his controls", async ({ browser }) => {
  const { page, errors, close } = await openFarm(browser, PLAIN_DENSITY);
  try {
    await castFromDock(page);
    await page.waitForFunction(() => (window as unknown as Handle).__stackacres.scene.cast?.phase === "tension", null, {
      timeout: 30_000,
    });
    await expect.poll(() => page.evaluate((key) => (window as unknown as Handle).__stackacres.game.scene.isActive(key), GAUGE_SCENE_KEY)).toBe(true);
    const escaped = await page.evaluate((key) => {
      const { scene, game } = (window as unknown as Handle).__stackacres;
      game.scene.getScene(key)?.giveUp();
      return scene.cast?.phase ?? null;
    }, GAUGE_SCENE_KEY);
    expect(escaped).toBe("snap");
    await page.waitForFunction(() => (window as unknown as Handle).__stackacres.scene.cast === null, null, { timeout: 15_000 });
    await expect.poll(() => page.evaluate((key) => (window as unknown as Handle).__stackacres.game.scene.isActive(key), GAUGE_SCENE_KEY)).toBe(false);

    await castFromDock(page);
    await page.waitForFunction(() => (window as unknown as Handle).__stackacres.scene.cast?.phase === "tension", null, {
      timeout: 30_000,
    });
    const landing = await page.evaluate((key) => {
      const { scene, game } = (window as unknown as Handle).__stackacres;
      scene.endFishingCast("landed");
      const phase = scene.cast?.phase ?? null;
      const anim = scene.player.anims.currentAnim?.key ?? null;
      game.scene.getScene(key)?.giveUp();
      return { phase, anim };
    }, GAUGE_SCENE_KEY);
    expect(landing.phase).toBe("landing");
    expect(landing.anim).toBe("tension_up");

    await page.evaluate(() =>
      (window as unknown as Handle).__stackacres.scene.revealCatch({ species: "trout", noun: "Trout" }),
    );
    await page.waitForFunction(() => (window as unknown as Handle).__stackacres.scene.cast?.phase === "show", null, {
      timeout: 10_000,
    });
    const held = await read(page);
    expect(held.facing).toBe("down");
    expect(held.anim).toBe("hold_down");
    expect(await page.evaluate(() => {
      const { cast, pos } = (window as unknown as Handle).__stackacres.scene;
      return cast?.fish && { x: cast.fish.x - pos.x, y: cast.fish.y - pos.y };
    })).toEqual({ x: 0, y: -12 });
    expect(
      await page.evaluate(() => String((window as unknown as Handle).__stackacres.scene.cast?.fish?.frame.name)),
    ).toBe(String(fishFrame("trout")));

    await page.evaluate(() => (window as unknown as Handle).__stackacres.scene.setUseHeld(true));
    await page.waitForFunction(() => (window as unknown as Handle).__stackacres.scene.cast === null, null, { timeout: 10_000 });
    await page.evaluate(() => (window as unknown as Handle).__stackacres.scene.setUseHeld(false));
    expect((await read(page)).phase).toBeNull();

    await castFromDock(page);
    await page.waitForFunction(() => (window as unknown as Handle).__stackacres.scene.cast?.phase === "tension", null, {
      timeout: 30_000,
    });
    await page.evaluate((key) => {
      const { scene, game } = (window as unknown as Handle).__stackacres;
      scene.endFishingCast("landed");
      game.scene.getScene(key)?.giveUp();
      scene.revealCatch(null);
    }, GAUGE_SCENE_KEY);
    await page.waitForFunction(() => (window as unknown as Handle).__stackacres.scene.cast === null, null, { timeout: 10_000 });

    expect(errors).toEqual([]);
  } finally {
    await close();
  }
});

test("the stick and the belt are refused mid-cast, and a tap backs out of one", async ({ browser }) => {
  // Plain density, like the other tests here that wait on the game's own clock: at three times the pixels a
  // machine with no graphics card draws too few frames for the float to settle in time.
  const { page, errors, close } = await openFarm(browser, PLAIN_DENSITY);
  try {
    await castFromDock(page);
    await page.waitForFunction(() => (window as unknown as Handle).__stackacres.scene.cast?.phase === "nibble", null, {
      timeout: 10_000,
    });
    const waiting = await read(page);

    await page.evaluate(() => (window as unknown as Handle).__stackacres.scene.setUseHeld(true));
    await page.waitForFunction(() => (window as unknown as Handle).__stackacres.scene.cast === null, null, { timeout: 10_000 });
    expect((await read(page)).pos).toEqual(waiting.pos);

    await castFromDock(page);
    await page.waitForFunction(() => (window as unknown as Handle).__stackacres.scene.cast?.phase === "nibble", null, {
      timeout: 10_000,
    });
    const away = await page.evaluate(
      (at) => (window as unknown as Handle).__stackacres.scene.clientPointFor(at.x, at.y),
      { x: NEAR_DOCK.x + 40, y: NEAR_DOCK.y },
    );
    await page.touchscreen.tap(away.x, away.y);
    await page.waitForFunction(() => (window as unknown as Handle).__stackacres.scene.cast === null, null, { timeout: 10_000 });
    await page.waitForTimeout(400);
    expect((await read(page)).walking).toBe(false);

    expect(errors).toEqual([]);
  } finally {
    await close();
  }
});

test("switching at the dock throws an open net and keeps it selected for a retry", async ({ browser }) => {
  const { page, errors, close } = await openFarm(browser, PLAIN_DENSITY);
  try {
    await castFromDock(page, 600, true);
    await page.waitForFunction(() => (window as unknown as Handle).__stackacres.scene.cast?.phase === "nibble");
    const gear = await page.evaluate(() => {
      const cast = (window as unknown as Handle).__stackacres.scene.cast!;
      return [cast.gear, cast.depth, cast.bobber.texture.key, cast.bobber.scaleX];
    });
    expect(gear).toEqual(["net", "bottom", "cast-net", 1]);
    await expect.poll(() => read(page), { timeout: 15000 }).toMatchObject({ gauge: true });
    await page.evaluate((key) => (window as unknown as Handle).__stackacres.game.scene.getScene(key)?.giveUp(), GAUGE_SCENE_KEY);
    await page.locator(".sa-fish-retry").click();
    const panel = page.locator(".sa-cast-gear");
    await panel.getByRole("button", { name: "Fishing kit" }).tap();
    await expect(panel.getByRole("button", { name: "Cast net" })).toHaveAttribute("aria-pressed", "true");
    await expect(panel.getByRole("button", { name: "Bottom" })).toHaveAttribute("aria-pressed", "true");
    await panel.getByRole("button", { name: "Rod" }).click();
    await expect.poll(() => page.evaluate(() => (window as unknown as Handle).__stackacres.scene.cast?.gear)).toBe("rod");
    expect(errors).toEqual([]);
  } finally {
    await close();
  }
});

test("a derby starts from the dock without charging a cast, and Back releases the farmer", async ({ browser }) => {
  const { page, errors, close } = await openFarm(browser);
  try {
    await aimFromDock(page);
    const setup = page.locator(".sa-cast-gear");
    await expect(setup.getByRole("button")).toHaveCount(3);
    await expect(setup.getByRole("button", { name: "Cast net" })).toBeHidden();
    await page.keyboard.press("KeyD");
    await expect(setup.getByRole("status")).toContainText("East");
    await page.keyboard.press("KeyW");
    await setup.getByRole("button", { name: "Fishing kit" }).tap();
    const direction = setup.getByRole("combobox", { name: "Cast direction" });
    await expect(direction).toHaveValue("up");
    await direction.selectOption("right");
    await expect(direction).toHaveValue("right");
    await page.keyboard.press("KeyE");
    await expect(page.locator(".sa-cast-meter.is-charging")).toHaveCount(0);
    await setup.getByRole("button", { name: "Trips & records" }).click();
    const trips = page.getByRole("dialog", { name: "Fishing trips" });
    const bounds = await trips.boundingBox();
    expect(bounds!.y).toBeGreaterThanOrEqual(0);
    expect(bounds!.y + bounds!.height).toBeLessThanOrEqual(LANDSCAPE_PHONE.height);
    await trips.getByRole("button", { name: "Start derby" }).click();
    await expect(trips).toBeHidden();
    await expect(setup).toContainText("Cast 1/3");
    await setup.getByRole("button", { name: "Back", exact: true }).click();
    await expect(page.locator(".sa-cast-meter")).toHaveCount(0);
    await expect.poll(() => page.evaluate(() => (window as unknown as Handle).__stackacres.scene.cast)).toBeNull();
    expect(errors).toEqual([]);
  } finally {
    await close();
  }
});

test("hold to cast shows the meter and releases a north-facing net beyond the dock", async ({ browser }) => {
  const { page, errors, close } = await openFarm(browser);
  try {
    await aimFromDock(page);
    const panel = page.locator(".sa-cast-gear");
    await panel.getByRole("button", { name: "Fishing kit" }).tap();
    await panel.getByRole("button", { name: "Cast net" }).click();
    await panel.getByRole("button", { name: "Done" }).tap();
    const trigger = panel.getByRole("button", { name: "Hold to cast" });
    await trigger.hover();
    await page.mouse.down();
    await expect(page.locator(".sa-cast-meter.is-charging")).toBeVisible();
    await page.mouse.up();
    await page.waitForFunction(() => (window as unknown as Handle).__stackacres.scene.cast?.phase === "nibble");
    const landing = await page.evaluate(() => {
      const { scene } = (window as unknown as Handle).__stackacres;
      const { x, y } = scene.cast!.bobber;
      return { x, y, from: scene.pos.x, screen: scene.clientPointFor(x, y) };
    });
    expect(landing.x).toBeCloseTo(landing.from);
    expect(landing.y + 12).toBeLessThan(80);
    expect(landing.screen.y).toBeGreaterThan(0);
    expect(errors).toEqual([]);
  } finally {
    await close();
  }
});
