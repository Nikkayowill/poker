import { HUNT_MIN_STALK_MS } from "@/lib/stackacres/hunt-shot";
import type { Band, BandAnimal } from "@/lib/stackacres/hunt-band";
import { admitGuest, openSave, standAt } from "./farm";
import { expect, test, type BrowserContext, type Page } from "./fixtures";

/**
 * A farm that is slow to answer a shot. The shot itself is not the point, so it goes wherever the hand is and the
 * farm's answer is a fixture, held back until the test lets it go.
 */

type Point = { x: number; y: number };

interface AimScene {
  clock: number;
  scale2: number;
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
const WOODS = { x: 536, y: 296 };

async function act<T>(context: BrowserContext, data: Record<string, unknown>): Promise<T> {
  const response = await context.request.post("/api/stackacres/actions", { data });
  expect(response.ok(), await response.text()).toBe(true);
  return (await response.json()) as T;
}

async function goHunting(context: BrowserContext, page: Page) {
  await admitGuest(context);
  await act(context, { action: "buy-hunting-weapon", weapon: "bow" });
  // The title screen is opened wide: at 568 the farm's Play button is not there yet when the helper looks for one.
  const size = page.viewportSize()!;
  await page.setViewportSize({ width: 844, height: 390 });
  await openSave(page, { hour: 11 });
  await page.setViewportSize(size);
  await standAt(page, "empire", WOODS);
  await page.getByRole("button", { name: "Hunt", exact: true }).click();
  await page.getByRole("checkbox", { name: /Easy aim/ }).check();
  await page.getByRole("button", { name: /Track game/ }).click();
  await expect(page.getByRole("button", { name: "Leave", exact: true })).toBeVisible();
}

/** Skips the walk along the prints: he is stood within bowshot of a grown animal, then picks it out by hand. */
async function drawOnAnAnimal(page: Page) {
  await page.waitForTimeout(HUNT_MIN_STALK_MS);
  // The animal can step away between looking and clicking, so a click that hits only grass is tried again.
  for (let tries = 1; ; tries += 1) {
    await pickOutAnAnimal(page);
    const opened = await page.waitForFunction((key) => {
      const aim = (window as unknown as Handle).__stackacres.scene.game.scene.getScene(key);
      return !!aim && aim.scale2 > 0 && aim.clock > 0;
    }, AIM_KEY, { timeout: tries < 4 ? 4_000 : 10_000 }).then(() => true, (error: unknown) => {
      if (tries >= 4) throw error;
      return false;
    });
    if (opened) return;
  }
}

async function pickOutAnAnimal(page: Page) {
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
  const find = () => page.evaluate(() => {
    const { scene } = (window as unknown as Handle).__stackacres;
    const animal = scene.hunt?.inSight(scene.pos);
    return animal ? scene.clientPointFor(animal.x, animal.y - 12) : null;
  });
  // The camera is still catching up with him, so wait until the animal holds still on screen.
  let at = await find();
  for (let looks = 0; looks < 30; looks += 1) {
    await page.waitForTimeout(80);
    const next = await find();
    const still = at && next && Math.hypot(next.x - at.x, next.y - at.y) < 2;
    at = next;
    if (still) break;
  }
  if (!at) return;
  await page.mouse.click(at.x, at.y);
}

/** Holds `take-shot` until `answer()`, then replies with the fixture. */
async function holdShot(context: BrowserContext, page: Page, reply: "harvest" | "refusal") {
  let answer = () => {};
  const held = new Promise<void>((resolve) => { answer = resolve; });
  let sent = 0;
  await page.route("**/api/stackacres/actions", async (route) => {
    if (!route.request().postData()?.includes('"take-shot"')) return route.fallback();
    sent += 1;
    const farm = (await (await context.request.get("/api/stackacres")).json()) as { units: unknown; revision: number };
    await held;
    await route.fulfill(reply === "harvest"
      ? { json: { ...farm, shot: { zone: "clean", species: "rabbit", stalk: 80, shot: 80, xp: 10, harvest: { item: "meat", quantity: 1, pelts: 0 } } } }
      : { status: 409, json: { error: "That hunt is over.", round: { units: farm.units, revision: farm.revision } } });
  });
  return { answer: () => answer(), sent: () => sent };
}

/** Draws for a second and a half of the game's own clock, which runs slow under a software renderer, then looses. */
async function fireOnce(page: Page) {
  const clock = () => page.evaluate((key) => (window as unknown as Handle).__stackacres.scene.game.scene.getScene(key)!.clock, AIM_KEY);
  await page.mouse.move(300, 160);
  const from = await clock();
  await page.mouse.down();
  await expect.poll(clock, { timeout: 30_000 }).toBeGreaterThan(from + 1_600);
  await page.mouse.up();
}

/** Every notice and review the page ever shows, so a second one cannot slip past between two looks. */
async function recordNotices(page: Page) {
  await page.evaluate(() => {
    const seen: string[] = [];
    (window as unknown as { __notices: string[] }).__notices = seen;
    new MutationObserver((changes) => {
      for (const node of changes.flatMap((change) => [...change.addedNodes])) {
        if (!(node instanceof HTMLElement)) continue;
        if (node.matches(".sa-toast")) seen.push(node.textContent ?? "");
      }
    }).observe(document.body, { childList: true, subtree: true });
  });
}
const notices = (page: Page) => page.evaluate(() => (window as unknown as { __notices: string[] }).__notices);

async function walksAgain(page: Page) {
  await standAt(page, "empire", WOODS);
  const to = await page.evaluate(() => (window as unknown as Handle).__stackacres.scene.clientPointFor(616, 296));
  await page.mouse.click(to.x, to.y);
  await expect.poll(() => page.evaluate(() => (window as unknown as Handle).__stackacres.scene.pos.x), { message: "he walks again" }).toBeGreaterThan(590);
}

async function turnUprightAndBack(page: Page) {
  const wide = page.viewportSize()!;
  await page.setViewportSize({ width: wide.height, height: wide.width });
  await page.waitForTimeout(600);
  await page.setViewportSize(wide);
}

// The review waits for the arrow to land and the scope to close, both on the game's slow clock here.
const UNCOVERED = { timeout: 45_000 };

for (const size of [{ width: 844, height: 390 }, { width: 568, height: 320 }]) {
  test.describe(`${size.width}×${size.height}`, () => {
    test.use({ viewport: size, hasTouch: true });

    test("a harvest confirmed after a phone turn shows on the one review, and the woods come back", async ({ context, page }) => {
      await goHunting(context, page);
      await drawOnAnAnimal(page);
      const farm = await holdShot(context, page, "harvest");
      await recordNotices(page);
      await fireOnce(page);

      const review = page.getByRole("dialog", { name: "How the hunt went" });
      await expect(review.getByRole("status")).toHaveText("Saving…", UNCOVERED);
      await turnUprightAndBack(page);
      await expect(review).toHaveCount(1);
      await expect(review.getByRole("status")).toHaveText("Saving…");
      farm.answer();
      await expect(review.getByRole("status")).toContainText("+10 Hunting");
      await turnUprightAndBack(page);
      await expect(review).toHaveCount(1);
      await review.getByRole("button", { name: "Done" }).click();
      await expect(review).toHaveCount(0);
      expect(farm.sent()).toBe(1);
      expect((await notices(page)).filter((text) => text.includes("+10 Hunting"))).toEqual([]);
      await walksAgain(page);
    });

    test("a harvest confirmed after the review was closed is still said, once", async ({ context, page }) => {
      await goHunting(context, page);
      await drawOnAnAnimal(page);
      const farm = await holdShot(context, page, "harvest");
      await recordNotices(page);
      await fireOnce(page);

      const review = page.getByRole("dialog", { name: "How the hunt went" });
      await expect(review.getByRole("status")).toHaveText("Saving…", UNCOVERED);
      await review.getByRole("button", { name: "Done" }).click();
      await turnUprightAndBack(page);
      await expect(review).toHaveCount(0);
      expect((await notices(page)).filter((text) => /Hunting|confirmed/.test(text))).toEqual([]);
      farm.answer();
      await expect.poll(async () => (await notices(page)).filter((text) => text.includes("+10 Hunting"))).toHaveLength(1);
      await page.waitForTimeout(2_500);
      expect((await notices(page)).filter((text) => text.includes("+10 Hunting"))).toHaveLength(1);
      await expect(review).toHaveCount(0);
      await walksAgain(page);
    });

    test("an answer during a free retry waits for the practice to be over", async ({ context, page }) => {
      await goHunting(context, page);
      await drawOnAnAnimal(page);
      const farm = await holdShot(context, page, "harvest");
      await recordNotices(page);
      await fireOnce(page);

      const review = page.getByRole("dialog", { name: "How the hunt went" });
      await review.getByRole("button", { name: "Retry free" }).click();
      const leave = page.getByRole("button", { name: "Done", exact: true });
      await expect(leave).toBeVisible();
      farm.answer();
      await page.waitForTimeout(1_500);
      expect((await notices(page)).filter((text) => text.includes("+10 Hunting"))).toEqual([]);
      await leave.click();
      await expect.poll(async () => (await notices(page)).filter((text) => text.includes("+10 Hunting"))).toHaveLength(1);
      await expect(page.getByRole("dialog")).toHaveCount(0);
    });

    test("a refusal that arrives after the review was closed is still said", async ({ context, page }) => {
      await goHunting(context, page);
      await drawOnAnAnimal(page);
      const farm = await holdShot(context, page, "refusal");
      await recordNotices(page);
      await fireOnce(page);

      await page.getByRole("dialog", { name: "How the hunt went" }).getByRole("button", { name: "Done" }).click();
      farm.answer();
      await expect.poll(async () => (await notices(page)).filter((text) => text.includes("No harvest was confirmed"))).toHaveLength(1);
      await walksAgain(page);
    });
  });
}

/** Answers each `take-shot` with the next reply in turn, and the last one from then on. */
async function answerInTurn(context: BrowserContext, page: Page, replies: ("harvest" | "throttled" | "saved")[]) {
  const bodies: Record<string, unknown>[] = [];
  await page.route("**/api/stackacres/actions", async (route) => {
    const body = route.request().postData() ?? "";
    if (!body.includes('"take-shot"')) return route.fallback();
    const reply = replies[Math.min(bodies.length, replies.length - 1)];
    bodies.push(JSON.parse(body) as Record<string, unknown>);
    if (reply === "throttled") return route.fulfill({ status: 429, headers: { "Retry-After": "1" }, json: { error: "Too many" } });
    const farm = (await (await context.request.get("/api/stackacres")).json()) as Record<string, unknown>;
    const shot = { zone: "clean", species: "rabbit", stalk: 80, shot: 80, xp: 10, harvest: { item: "meat", quantity: 1, pelts: 0 } };
    await route.fulfill({ json: reply === "harvest" ? { ...farm, shot } : farm });
  });
  return bodies;
}

test.describe("a shot the farm did not take in first time", () => {
  test.use({ viewport: { width: 844, height: 390 }, hasTouch: true });

  test("a throttled shot is kept, sent again and confirmed on the same review", async ({ context, page }) => {
    await goHunting(context, page);
    await drawOnAnAnimal(page);
    const sent = await answerInTurn(context, page, ["throttled", "harvest"]);
    await recordNotices(page);
    await fireOnce(page);

    const review = page.getByRole("dialog", { name: "How the hunt went" });
    await expect(review.getByRole("status")).toContainText("+10 Hunting", UNCOVERED);
    expect(sent).toHaveLength(2);
    expect(sent[1].attemptId, "the same hunt, so the server can only settle it once").toBe(sent[0].attemptId);
    expect(sent[1].arrows).toEqual(sent[0].arrows);
    // Nothing more goes out once it is settled.
    await page.waitForTimeout(12_000);
    expect(sent).toHaveLength(2);
    await expect(review).toHaveCount(1);
  });

  test("another hunt waits until the last shot is settled, then can start", async ({ context, page }) => {
    await goHunting(context, page);
    await drawOnAnAnimal(page);
    const replies: ("harvest" | "throttled")[] = ["throttled"];
    const sent = await answerInTurn(context, page, replies);
    await fireOnce(page);
    const review = page.getByRole("dialog", { name: "How the hunt went" });
    await expect(review.getByRole("status")).toContainText("Your shot is kept", UNCOVERED);
    await review.getByRole("button", { name: "Done" }).click();

    await page.getByRole("button", { name: "Hunt", exact: true }).click();
    // Nothing is on its way at this moment: the shot is waiting for its next turn.
    await expect(page.getByRole("button", { name: "Saving the last shot…" })).toBeDisabled();
    await expect(page.getByRole("button", { name: /Track game/ })).toHaveCount(0);

    replies.push("harvest");
    replies.shift();
    await expect(page.getByRole("button", { name: /Track game/ })).toBeEnabled({ timeout: 45_000 });
    const asked = sent.length;
    await page.waitForTimeout(3_000);
    expect(sent).toHaveLength(asked);
  });

  test("a shot fired offline is not reported as lost, and goes out on reconnecting", async ({ context, page }) => {
    await goHunting(context, page);
    await drawOnAnAnimal(page);
    const sent = await answerInTurn(context, page, ["harvest"]);
    await context.setOffline(true);
    await fireOnce(page);

    const status = page.getByRole("dialog", { name: "How the hunt went" }).getByRole("status");
    await expect(status).toContainText("Your shot is kept", UNCOVERED);
    expect(sent).toHaveLength(0);
    await context.setOffline(false);
    await expect(status).toContainText("+10 Hunting", { timeout: 20_000 });
    expect(sent).toHaveLength(1);
  });

  test("a save whose details were lost does not say Saving… for good", async ({ context, page }) => {
    await goHunting(context, page);
    await drawOnAnAnimal(page);
    const sent = await answerInTurn(context, page, ["saved"]);
    await fireOnce(page);

    const status = page.getByRole("dialog", { name: "How the hunt went" }).getByRole("status");
    await expect(status).toContainText("Saved.", UNCOVERED);
    expect(sent).toHaveLength(1);
  });

  test("reloading while a shot is still saving keeps one harvest at most and shows no old review", async ({ context, page }) => {
    await goHunting(context, page);
    await drawOnAnAnimal(page);
    let release = () => {};
    const held = new Promise<void>((resolve) => { release = resolve; });
    let settled: Promise<unknown> = Promise.resolve();
    // The real server settles it, but this page is gone before the answer gets back.
    await page.route("**/api/stackacres/actions", async (route) => {
      const body = route.request().postData() ?? "";
      if (!body.includes('"take-shot"')) return route.fallback();
      const answer = context.request.post("/api/stackacres/actions", { data: JSON.parse(body) as Record<string, unknown> });
      settled = answer;
      await held;
      await route.abort().catch(() => {});
    });
    await fireOnce(page);
    await expect(page.getByRole("dialog", { name: "How the hunt went" }).getByRole("status")).toHaveText("Saving…", UNCOVERED);
    await settled;
    const pack = async () => ((await (await context.request.get("/api/stackacres")).json()) as { inventory: Record<string, number> }).inventory;
    const before = await pack();
    release();
    await page.unroute("**/api/stackacres/actions");
    await page.reload();
    await openSave(page, { hour: 11 });
    await expect(page.getByRole("dialog", { name: "How the hunt went" })).toHaveCount(0);
    expect(await pack()).toEqual(before);
    await walksAgain(page);
  });
});
