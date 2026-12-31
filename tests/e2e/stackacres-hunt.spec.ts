import type { HuntAimOptions } from "@/components/arcade/stackacres-td/hunt-aim-scene";
import {
  arrowsProblem,
  HUNT_MIN_STALK_MS,
  dropAt,
  driftFor,
  flightMsFor,
  markFor,
  quarryAt,
  quarryBeats,
  rangeFor,
  resolveArrows,
  type Arrow,
  type ShotParams,
} from "@/lib/stackacres/hunt-shot";
import type { Band, BandAnimal } from "@/lib/stackacres/hunt-band";
import type { ShotOutcome } from "@/lib/stackacres/hunt-types";
import { admitGuest, openSave, standAt } from "./farm";
import { expect, test, type BrowserContext, type Page } from "./fixtures";

/**
 * The rules of a hunt have unit tests. These play one with a real pointer, because the browser draws the shot and the
 * server works it out again from what the hands did: only a hunt played through both shows that they agree.
 */

type Point = { x: number; y: number };

interface AimScene {
  options: HuntAimOptions;
  clock: number;
  aim: Point;
  scale2: number;
  drawId: number | null;
}

interface FarmScene {
  pos: Point;
  hunt: { band: Band; inSight(from: Point): BandAnimal | null; hidden(from: Point, to: Point): boolean } | null;
  game: { scene: { getScene(key: string): AimScene | null } };
  isBlockedAt(at: Point): boolean;
  clientPointFor(x: number, y: number): Point;
}

type Handle = { __stackacres: { scene: FarmScene } };

const AIM_KEY = "stackacres-hunt-aim";
const HELD_MS = 1_600;
const WOODS = { x: 536, y: 296 };

async function act<T>(context: BrowserContext, data: Record<string, unknown>): Promise<T> {
  const response = await context.request.post("/api/stackacres/actions", { data });
  expect(response.ok(), await response.text()).toBe(true);
  return (await response.json()) as T;
}

const inventory = async (context: BrowserContext) =>
  ((await (await context.request.get("/api/stackacres")).json()) as { inventory: Record<string, number> }).inventory;

async function goHunting(context: BrowserContext, page: Page) {
  await admitGuest(context);
  await act(context, { action: "buy-hunting-weapon", weapon: "bow" });
  await openSave(page, { hour: 11 });
  await standAt(page, "empire", WOODS);
  await page.getByRole("button", { name: "Hunt", exact: true }).click();
  await page.getByRole("checkbox", { name: /Easy aim/ }).check();
  await page.getByRole("button", { name: /Track game/ }).click();
  await expect(page.getByRole("button", { name: "Leave", exact: true })).toBeVisible();
}

/** Skips the walk along the prints: he is stood within bowshot of a grown animal, then picks it out by hand. */
async function drawOnAnAnimal(page: Page) {
  // Teleporting skips the stalk. Let the same minimum time pass as on a real walk.
  await page.waitForTimeout(HUNT_MIN_STALK_MS);
  await page.waitForFunction(() => {
    const world = window as unknown as Handle & { __movedAt?: number };
    const { scene } = world.__stackacres;
    const { hunt } = scene;
    if (!hunt || hunt.band.phase !== "feeding") return false;
    if (hunt.inSight(scene.pos)) return true;
    // It comes out of the trees over half a second, so give it that before trying another spot.
    if (performance.now() - (world.__movedAt ?? 0) < 1_200) return false;
    const { wind } = hunt.band;
    const spot = hunt.band.animals
      .filter((animal) => !animal.young)
      .flatMap((animal) => Array.from({ length: 24 }, (_, i) => (i * Math.PI) / 12).map((turn) => ({
        animal,
        at: { x: animal.x + Math.cos(turn) * 78, y: animal.y + Math.sin(turn) * 78 },
        // Downwind of it, where it cannot catch his scent.
        downwind: Math.cos(turn) * wind.x + Math.sin(turn) * wind.y,
      })))
      .filter(({ animal, at }) => !scene.isBlockedAt(at) && !hunt.hidden(animal, at))
      .sort((one, other) => other.downwind - one.downwind)[0];
    if (spot) {
      scene.pos = spot.at;
      world.__movedAt = performance.now();
    }
    return false;
  }, null, { timeout: 20_000, polling: 100 });
  const at = await page.evaluate(() => {
    const { scene } = (window as unknown as Handle).__stackacres;
    const animal = scene.hunt!.inSight(scene.pos)!;
    return scene.clientPointFor(animal.x, animal.y - 12);
  });
  await page.mouse.click(at.x, at.y);
  await page.waitForFunction((key) => {
    const aim = (window as unknown as Handle).__stackacres.scene.game.scene.getScene(key);
    return !!aim && aim.scale2 > 0 && aim.clock > 0;
  }, AIM_KEY, { timeout: 10_000 });
}

const aimState = (page: Page) =>
  page.evaluate((key) => {
    const { options, clock, aim, scale2, drawId } = (window as unknown as Handle).__stackacres.scene.game.scene.getScene(key)!;
    return { options, clock, aim: { ...aim }, scale2, drawn: drawId !== null };
  }, AIM_KEY);

/** When and where to let go. The shot has to be good a little early, a little late and a little off, as a hand is. */
function planShot(params: ShotParams, from: number): { at: Point; releaseMs: number } {
  const beats = quarryBeats(params);
  const mark = markFor(params);
  for (let releaseMs = from; releaseMs < 27_000; releaseMs += 50) {
    const animal = quarryAt(params, beats, releaseMs + flightMsFor(params), null);
    const at = {
      x: animal.x + mark.x * animal.facing - driftFor(params, releaseMs),
      y: mark.y + dropAt(params.weapon, rangeFor(params)),
    };
    const good = [-100, 0, 100, 250].every((late) => [HELD_MS - 300, HELD_MS + 300].every((held) => [-1, 1].every((off) => {
      const arrow: Arrow = { pressMs: releaseMs + late - held, releaseMs: releaseMs + late, x: at.x + off, y: at.y + off };
      const result = resolveArrows(params, [arrow]);
      return arrowsProblem(params, [arrow]) === null && result.zone === "clean";
    })));
    if (good) return { at, releaseMs };
  }
  throw new Error(`a ${params.species} that never stands still long enough for a shot`);
}

/** Holds, aims and looses one clean shot, and hands back the request that settles it. */
async function shootClean(page: Page) {
  const opened = await aimState(page);
  const plan = planShot(opened.options, opened.clock + HELD_MS + 1_500);
  await page.waitForFunction(([key, when]) =>
    (window as unknown as Handle).__stackacres.scene.game.scene.getScene(key)!.clock >= when,
  [AIM_KEY, plan.releaseMs - HELD_MS] as const, { polling: "raf", timeout: 40_000 });

  const start = { x: 640, y: 360 };
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  let hand = start;
  // Drags until the pins are on the mark, as an eye would. Every step is the player's own drag.
  for (let nudge = 0; nudge < 4; nudge++) {
    const { aim, scale2, options, drawn } = await aimState(page);
    expect(drawn, "holding the button draws the bow").toBe(true);
    const off = { x: plan.at.x - aim.x, y: plan.at.y - aim.y };
    if (Math.hypot(off.x, off.y) < 0.8) break;
    const perPixel = (0.6 * options.dpr) / scale2;
    hand = { x: hand.x + off.x / perPixel, y: hand.y - off.y / perPixel };
    await page.mouse.move(hand.x, hand.y);
  }
  await page.waitForFunction(([key, when]) =>
    (window as unknown as Handle).__stackacres.scene.game.scene.getScene(key)!.clock >= when,
  [AIM_KEY, plan.releaseMs] as const, { polling: "raf" });
  const settled = page.waitForResponse((response) => response.request().postData()?.includes('"take-shot"') ?? false);
  await page.mouse.up();
  return { opened, settled };
}

test("a hunt played through brings home what the shot showed, and keeps it", async ({ context, page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await goHunting(context, page);
  await drawOnAnAnimal(page);

  const { opened, settled } = await shootClean(page);

  const response = await settled;
  expect(response.ok(), await response.text()).toBe(true);
  const { shot } = (await response.json()) as { shot: ShotOutcome };
  expect(shot, "the server saw the same clean hit").toMatchObject({ species: opened.options.species, zone: "clean" });
  // A fox or a coyote is all pelt and no meat.
  const { item, quantity, pelts } = shot.harvest!;
  expect(quantity + pelts).toBeGreaterThan(0);
  const larder = async () => {
    const held = await inventory(context);
    return { meat: held[item] ?? 0, pelts: held.pelt ?? 0 };
  };

  const verdict = page.getByRole("dialog", { name: "How the hunt went" });
  await expect(verdict).toBeVisible();
  await expect(verdict.getByRole("status")).toContainText(`+${shot.xp} Hunting`);
  await verdict.getByRole("button", { name: "Done" }).click();
  await expect(verdict).toHaveCount(0);
  expect(await larder()).toEqual({ meat: quantity, pelts });

  // Back on his feet, with the woods his again.
  await expect(page.getByRole("button", { name: "Leave", exact: true })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Hunt", exact: true })).toBeVisible();

  await page.reload();
  await openSave(page, { hour: 11 });
  expect(await larder()).toEqual({ meat: quantity, pelts });
});

test("a shot the farm is still saving is not reported as lost", async ({ context, page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await goHunting(context, page);
  await drawOnAnAnimal(page);
  // What a slow first request gets back: the farm as it was read, marked as not finished.
  await page.route("**/api/stackacres/actions", async (route) => {
    if (!route.request().postData()?.includes('"take-shot"')) return route.fallback();
    const farm = await (await context.request.get("/api/stackacres")).json();
    await route.fulfill({ json: { ...farm, stillSaving: true } });
  });
  await shootClean(page);

  const verdict = page.getByRole("dialog", { name: "How the hunt went" });
  await expect(verdict).toContainText("Your shot is kept", { timeout: 30_000 });
  await expect(verdict).not.toContainText("Nothing was brought home");
});

test("turning the phone upright mid-shot and back does not strand the hunter", async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 844, height: 390 }, hasTouch: true });
  try {
    const page = await context.newPage();
    await goHunting(context, page);
    await drawOnAnAnimal(page);

    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(600);
    await page.setViewportSize({ width: 844, height: 390 });

    await page.getByRole("button", { name: "Leave", exact: true }).click();
    await expect(page.getByRole("button", { name: "Hunt", exact: true })).toBeVisible();
    await standAt(page, "empire", WOODS);
    const to = await page.evaluate(() => (window as unknown as Handle).__stackacres.scene.clientPointFor(616, 296));
    await page.mouse.click(to.x, to.y);
    await expect.poll(() => page.evaluate(() => (window as unknown as Handle).__stackacres.scene.pos.x), { message: "he walks again" }).toBeGreaterThan(590);
    expect(Object.keys(await inventory(context)).filter((item) => /meat|venison|pelt/.test(item))).toEqual([]);
  } finally {
    await context.close();
  }
});
