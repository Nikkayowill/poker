import { expect, test, type BrowserContext, type Page } from "./fixtures";
import { tapTownPerson } from "./town-people";
import { AIM_CLOSE_MS, AIM_TARGET_RADIUS, resolveAim } from "../../lib/stackacres/hunt-aim";

/**
 * Ray's walk-through (lib/stackacres/tutorial.ts): he walks to each place and waits, talks when the player
 * catches up, and holds the game until his words are read. Every other spec turns the opening and this off,
 * so these ask for it in the address with `?tutorial=1`.
 */

test.use({ viewport: { width: 932, height: 430 } });

const ADMIN_SECRET = "playwright-admin-secret";

async function admitFarmer(context: BrowserContext) {
  const { profile } = (await (await context.request.post("/api/profile")).json()) as { profile: { id: string } };
  expect((await context.request.post("/api/admin/session", { data: { secret: ADMIN_SECRET } })).ok()).toBe(true);
  expect(
    (await context.request.post("/api/admin/stackacres-access", { data: { profileId: profile.id, allowed: true } })).ok(),
  ).toBe(true);
}

async function openFarm(page: Page, address = "/games/stackacres?tutorial=1") {
  await page.addInitScript(() => window.localStorage.setItem("sa-ray-welcomed", "1"));
  await page.goto(address);
  await page.getByRole("button", { name: "Play", exact: true }).click({ timeout: 30_000 });
  await page.waitForFunction(() => Boolean((window as unknown as { __stackacres?: unknown }).__stackacres), undefined, { timeout: 30_000 });
}

type Scene = {
  npcPoint: (name: string) => { x: number; y: number } | null;
  farmerPoint: () => { x: number; y: number };
  walkToPerson: (name: string) => string | null;
  clientPointFor: (x: number, y: number) => { x: number; y: number };
  isWalking: () => boolean;
};
const rayAt = (page: Page) => page.evaluate(() => (window as unknown as { __stackacres: { scene: Scene } }).__stackacres.scene.npcPoint("ray"));
const walkToRay = (page: Page) =>
  page.evaluate(() => (window as unknown as { __stackacres: { scene: Scene } }).__stackacres.scene.walkToPerson("ray"));

const dialog = (page: Page) => page.getByTestId("tutorial-dialog");
const banner = (page: Page) => page.locator(".sa-tutorial-task");

test("Ray talks first, the game holds while he does, and each stop waits for the player", async ({ context, page }) => {
  test.setTimeout(180_000);
  await admitFarmer(context);
  await openFarm(page);

  // The farmer starts a few steps from him, so he talks straight away.
  await expect(dialog(page)).toContainText("Let me show you how this place works", { timeout: 30_000 });
  // The game is held: the sheet covers the whole screen.
  const box = await dialog(page).boundingBox();
  expect(box?.width).toBeGreaterThanOrEqual(900);
  expect(box?.height).toBeGreaterThanOrEqual(400);

  await dialog(page).getByRole("button", { name: "Next" }).click();
  await expect(dialog(page)).toContainText("Then it's your turn");
  await dialog(page).getByRole("button", { name: "Okay" }).click();

  // Now he walks ahead to the field and waits, and the screen says to follow.
  await expect(dialog(page)).toHaveCount(0);
  await expect(banner(page)).toContainText("Follow Ray to the field.");
  await expect.poll(async () => (await rayAt(page))?.x ?? 0, { timeout: 15_000 }).toBeGreaterThan(500);

  // Once he is there and the player is by him, his words come. Asking for something brings one line saying what.
  await walkToRay(page);
  await expect(dialog(page)).toContainText("This grass is yours to dig", { timeout: 30_000 });
  await dialog(page).getByRole("button", { name: "Next" }).click();
  await expect(dialog(page)).toContainText("Pick the Hoe", { timeout: 30_000 });
  await dialog(page).getByRole("button", { name: "Got it" }).click();
  await expect(banner(page)).toContainText("Pick the Hoe, then tap bare grass to dig a bed.");
  await expect(banner(page)).toContainText("2 of 13");
});

test("skipping ends it for good, and Ray goes back to his day", async ({ context, page }) => {
  test.setTimeout(180_000);
  await admitFarmer(context);
  await openFarm(page);
  await expect(dialog(page)).toBeVisible({ timeout: 30_000 });
  await dialog(page).getByRole("button", { name: "Skip walk-through" }).click();
  await expect(dialog(page)).toHaveCount(0);
  await expect(banner(page)).toHaveCount(0);

  // A reload without asking for it does not bring it back.
  await page.goto("/games/stackacres");
  await page.getByRole("button", { name: "Play", exact: true }).click({ timeout: 30_000 });
  await page.waitForFunction(() => Boolean((window as unknown as { __stackacres?: unknown }).__stackacres), undefined, { timeout: 30_000 });
  await page.waitForTimeout(2500);
  await expect(dialog(page)).toHaveCount(0);
  await expect(banner(page)).toHaveCount(0);
});

/** Where bare grass is, a few steps from where Ray waits at the field: the hoe can break it. */

test("each thing Ray asks for moves it on only when the player has really done it", async ({ context, page }) => {
  test.setTimeout(240_000);
  await admitFarmer(context);
  // Ray's seed pouch comes at the end of the opening, which these specs skip.
  expect((await context.request.post("/api/stackacres/actions", { data: { action: "claim-starter-seeds" } })).ok()).toBe(true);
  await openFarm(page);
  const slots = page.locator(".sa-belt-slot");
  const inScene = <T,>(run: (scene: Scene) => T) =>
    page.evaluate(`(${run.toString()})(window.__stackacres.scene)`) as Promise<Awaited<T>>;

  // Read Ray through to the hoe.
  const click = async (name: string | RegExp) => dialog(page).getByRole("button", { name }).click();
  await expect(dialog(page)).toContainText("Let me show you", { timeout: 30_000 });
  await click("Next");
  await click("Okay");
  await walkToRay(page);
  await expect(dialog(page)).toContainText("This grass is yours to dig", { timeout: 30_000 });
  await click("Next");
  await expect(dialog(page)).toContainText("Pick the Hoe", { timeout: 30_000 });
  await click("Got it");
  await expect(banner(page)).toContainText("Pick the Hoe");

  // Tapping the ground with the wrong tool does not count. Walking does not either.
  await slots.nth(1).click();
  // The camera follows him, so the bed's place on screen is worked out again before every tap.
  const tapBed = async () => {
    await page.waitForFunction(() => !(window as unknown as { __stackacres: { scene: Scene } }).__stackacres.scene.isWalking());
    const bed = await inScene((scene) => scene.clientPointFor(504, 392));
    await page.mouse.click(bed.x, bed.y);
  };
  await tapBed();
  // Digging the bed is what moves him on: now he asks for seed.
  await expect(dialog(page)).toContainText("Now seed", { timeout: 30_000 });
  await click("Got it");
  await expect(banner(page)).toContainText("Pick the seed pouch");

  await slots.nth(3).click();
  await tapBed();
  await expect(dialog(page)).toContainText("Seeds need water", { timeout: 30_000 });
  await click("Got it");
  await expect(banner(page)).toContainText("Pick the can");

  await slots.nth(2).click();
  await tapBed();
  // Watered: on to the well, which is only a stop.
  await expect(banner(page)).toContainText("Follow Ray to the well", { timeout: 30_000 });
});

/** Picks the walk-through up at a saved step (by name), the way a reload does, so a spec need not play the steps before it. */
async function resumeAt(context: BrowserContext, page: Page, stepId: string) {
  const { profile } = (await (await context.request.post("/api/profile")).json()) as { profile: { id: string } };
  expect((await context.request.post("/api/admin/session", { data: { secret: ADMIN_SECRET } })).ok()).toBe(true);
  expect(
    (await context.request.post("/api/admin/stackacres-access", { data: { profileId: profile.id, allowed: true } })).ok(),
  ).toBe(true);
  await page.addInitScript(
    ([id, at]) => window.localStorage.setItem(`stackacres-tutorial:${id}`, JSON.stringify({ step: 0, id: at, phase: "arrive", page: 0 })),
    [profile.id, stepId] as const,
  );
  return profile.id;
}

const place = (page: Page, area: string, at: { x: number; y: number }) =>
  page.evaluate(
    ([where, point]) => (window as unknown as { __stackacres: { scene: { placeFarmer: (a: string, p: unknown) => Promise<void> } } }).__stackacres.scene.placeFarmer(where as string, point),
    [area, at] as const,
  );

test("Ray waits at the cave, is already in the Deep Woods when the player comes through, and holds the game for his words", async ({ context, page }) => {
  test.setTimeout(240_000);
  await resumeAt(context, page, "cave");
  await openFarm(page, "/games/stackacres");

  // On the Homestead he waits by the cave in the northeast hill.
  await expect(banner(page)).toContainText("Follow Ray up to the cave.", { timeout: 30_000 });
  await expect.poll(async () => (await rayAt(page))?.x ?? 0, { timeout: 90_000 }).toBeGreaterThan(900);
  await walkToRay(page);
  await expect(dialog(page)).toContainText("opens onto the Deep Woods", { timeout: 30_000 });
  await dialog(page).getByRole("button", { name: "Next" }).click();
  await dialog(page).getByRole("button", { name: "Okay" }).click();
  await expect(banner(page)).toContainText("Follow Ray through the cave.");

  // Through the cave he is already standing in the woods, and asks for one shot.
  await place(page, "thicket", { x: 320, y: 430 });
  await expect.poll(async () => Math.round((await rayAt(page))?.x ?? 0), { timeout: 15_000 }).toBe(300);
  await walkToRay(page);
  await expect(dialog(page)).toContainText("The Deep Woods", { timeout: 30_000 });
  await dialog(page).getByRole("button", { name: "Next" }).click();
  await dialog(page).getByRole("button", { name: "Next" }).click();
  await dialog(page).getByRole("button", { name: "Got it" }).click();
  await expect(banner(page)).toContainText("Tap the clearing, creep up, hold, and let go in the green.");
});

/**
 * What the browser sees of the hunt scope while a stalk is up, reached through the dev-only `__stackacres` handle.
 * These are the scope's own fields, read the way the scene reads them; a rename there fails this spec loudly.
 */
type ScopeHandle = {
  state: { phase: string; quarry: { x: number; y: number } };
  resolved: boolean;
  aimMs: number;
  holdStartMs: number | null;
  useDown: () => void;
  useUp: () => void;
};
type Handle = {
  game: { scene: { getScene: (key: string) => ScopeHandle | null } };
  scene: { farmerPoint: () => { x: number; y: number }; setStick: (push: { x: number; y: number } | null) => void };
};
type HuntStartedBody = { huntStarted?: { species: string; mature: boolean; level: number; assist: boolean; seed?: number; attemptId?: string; blocked?: string } };
type ShotBody = { shot?: { harvest?: { item: string; quantity: number }; spooked?: string } };

const actionResponse = (page: Page, action: string) =>
  page.waitForResponse((r) => r.url().includes("/api/stackacres/actions") && (r.request().postData() ?? "").includes(`"action":"${action}"`));

/**
 * Walks the farmer up on the animal with the stick and, the first moment it is in range once the stalk has lasted
 * `minStalkMs` (the server will not believe a shot from a stalk that lasted no time), taps it to open the ring.
 * The animal wanders, so the tap is made in the same tick the range is seen. "lost" is a stalk the animal ended.
 */
const stalkAndAim = (page: Page, startedAt: number, minStalkMs: number) =>
  page.evaluate(async ([from, minMs]) => {
    const handle = (window as unknown as { __stackacres: Handle }).__stackacres;
    const began = performance.now();
    let outcome = "timeout";
    while (performance.now() - began < 45_000) {
      // A scope that has finished is still registered with Phaser for a moment, so `resolved` is the real tell.
      const scope = handle.game.scene.getScene("stackacres-hunt-scope");
      if (!scope || scope.resolved || scope.state.phase === "fled") {
        outcome = "lost";
        break;
      }
      if (scope.state.phase === "inRange" && Date.now() - from >= minMs) {
        scope.useDown();
        // Read again: the press has moved the phase on from the "inRange" it was just checked against.
        outcome = (scope.state.phase as string) === "aiming" ? "aiming" : "timeout";
        break;
      }
      const me = handle.scene.farmerPoint();
      const dx = scope.state.quarry.x - me.x;
      const dy = scope.state.quarry.y - me.y;
      const distance = Math.hypot(dx, dy);
      handle.scene.setStick(distance > 1 ? { x: dx / distance, y: dy / distance } : null);
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
    handle.scene.setStick(null);
    return outcome;
  }, [startedAt, minStalkMs] as const);

test("the first hunt plays through with Ray: a grown rabbit, a clean shot on the server's own replay, then his words", async ({ context, page }) => {
  test.setTimeout(150_000);
  await resumeAt(context, page, "woods");
  await openFarm(page, "/games/stackacres");
  await place(page, "thicket", { x: 320, y: 430 });
  await expect.poll(async () => Math.round((await rayAt(page))?.x ?? 0), { timeout: 15_000 }).toBe(300);
  await walkToRay(page);
  await expect(dialog(page)).toContainText("The Deep Woods", { timeout: 30_000 });
  await dialog(page).getByRole("button", { name: "Next" }).click();
  await dialog(page).getByRole("button", { name: "Next" }).click();
  await dialog(page).getByRole("button", { name: "Got it" }).click();
  await expect(banner(page)).toContainText("Tap the clearing");

  const scopeDo = <T,>(run: (scope: ScopeHandle) => T) =>
    page.evaluate(`(${run.toString()})(window.__stackacres.game.scene.getScene("stackacres-hunt-scope"))`) as Promise<Awaited<T>>;

  let landed = false;
  // A stalk can be lost to a sharp-eyed rabbit. That costs nothing, so tap the clearing again.
  for (let attempt = 0; attempt < 5 && !landed; attempt += 1) {
    const started = actionResponse(page, "start-hunt");
    // Low in the clearing: the task banner covers the top of the screen.
    const brush = (await page.evaluate("window.__stackacres.scene.clientPointFor(275, 350)")) as { x: number; y: number };
    await page.mouse.click(brush.x, brush.y);
    const info = ((await (await started).json()) as HuntStartedBody).huntStarted!;
    // The very first hunt is a grown rabbit, which needs no tag, whatever the woods would have rolled.
    expect(info).toMatchObject({ species: "rabbit", mature: true });
    expect(info.blocked).toBeUndefined();
    // Stamped after the server's own stamp, so waiting out the stalk from here is never short.
    const startedAt = Date.now();

    if ((await stalkAndAim(page, startedAt, 2_400)) !== "aiming") continue;
    // The ring is open. Press and hold to steady the breath.
    await page.waitForTimeout(120);
    const holdStartMs = await scopeDo((scope) => {
      scope.useDown();
      return scope.holdStartMs;
    });
    expect(holdStartMs).not.toBeNull();

    // Let go the instant the ring sits in the green, worked out from the same seed the server will replay.
    const aim = { species: info.species as "rabbit", level: info.level, assist: info.assist, seed: info.seed! };
    let best = { ms: 0, off: 1 };
    for (let ms = Math.round(AIM_CLOSE_MS * 0.6); ms <= Math.round(AIM_CLOSE_MS * 0.9); ms += 4) {
      const result = resolveAim(aim, { releaseMs: ms, holdStartMs });
      if (!result.ok || !result.quality) continue;
      const off = Math.abs(result.radius - AIM_TARGET_RADIUS);
      if (off < best.off) best = { ms, off };
    }
    expect(best.ms, "the seed has a clean release").toBeGreaterThan(0);
    const shot = actionResponse(page, "take-shot");
    // Standing by Ray when the shot lands: he must still wait for the hunt's own banner to finish.
    await place(page, "thicket", { x: 296, y: 384 });
    await page.evaluate(async (releaseAt) => {
      const scope = (window as unknown as { __stackacres: Handle }).__stackacres.game.scene.getScene("stackacres-hunt-scope")!;
      while (scope.aimMs < releaseAt && !scope.resolved) await new Promise((resolve) => requestAnimationFrame(() => resolve(null)));
      scope.useUp();
    }, best.ms);
    const body = (await (await shot).json()) as ShotBody;
    expect(body.shot?.spooked).toBeUndefined();
    expect(body.shot?.harvest?.quantity).toBeGreaterThanOrEqual(1);
    landed = true;
  }
  expect(landed, "a stalk reached the shot within five tries").toBe(true);

  // The clean shot is what moves Ray on. The player is beside him, but his words wait until the hunt scene is gone
  // (it holds its banner for a second or so), then he talks about tags and heads for the Far Field.
  await page.waitForTimeout(500);
  await expect(dialog(page)).toHaveCount(0);
  await expect(dialog(page)).toContainText("Rabbits are free to take", { timeout: 30_000 });
  await dialog(page).getByRole("button", { name: "Next" }).click();
  await expect(dialog(page)).toContainText("Hunting Tag");
  await dialog(page).getByRole("button", { name: "Okay" }).click();
  await expect(banner(page)).toContainText("east gate to the Far Field");
});

test("a farm that has already taken an animal is not asked to hunt again, and Ray moves straight on", async ({ context, page }) => {
  test.setTimeout(150_000);
  await resumeAt(context, page, "woods");
  // Take a rabbit through the API first, the way a player who wandered into the woods early would have.
  const post = (data: object) => context.request.post("/api/stackacres/actions", { data });
  const startedAt = Date.now();
  const started = ((await (await post({ action: "start-hunt", assist: false })).json()) as HuntStartedBody).huntStarted!;
  expect(started.blocked).toBeUndefined();
  const aim = { species: started.species as "rabbit", level: started.level, assist: started.assist, seed: started.seed! };
  const holdStartMs = 200;
  let best = { ms: 0, off: 1 };
  for (let ms = Math.round(AIM_CLOSE_MS * 0.6); ms <= Math.round(AIM_CLOSE_MS * 0.9); ms += 4) {
    const result = resolveAim(aim, { releaseMs: ms, holdStartMs });
    if (!result.ok || !result.quality) continue;
    const off = Math.abs(result.radius - AIM_TARGET_RADIUS);
    if (off < best.off) best = { ms, off };
  }
  expect(best.ms).toBeGreaterThan(0);
  // The server wants the stalk to have lasted a while before it believes the shot.
  await page.waitForTimeout(Math.max(0, best.ms + 2_400 - (Date.now() - startedAt)));
  const shot = (await (await post({ action: "take-shot", attemptId: started.attemptId, releaseMs: best.ms, holdStartMs })).json()) as ShotBody;
  expect(shot.shot?.harvest?.quantity).toBeGreaterThanOrEqual(1);

  await openFarm(page, "/games/stackacres");
  await place(page, "thicket", { x: 320, y: 430 });
  await expect.poll(async () => Math.round((await rayAt(page))?.x ?? 0), { timeout: 15_000 }).toBe(300);
  await walkToRay(page);
  await expect(dialog(page)).toContainText("The Deep Woods", { timeout: 30_000 });
  await dialog(page).getByRole("button", { name: "Next" }).click();
  await dialog(page).getByRole("button", { name: "Next" }).click();
  await dialog(page).getByRole("button", { name: "Got it" }).click();
  // No shot is asked for. The player is already beside him, so he goes straight on to tags.
  await expect(dialog(page)).toContainText("Rabbits are free to take", { timeout: 30_000 });
  await expect(banner(page)).toHaveCount(0);
});

test("Ray waits at each gate, then at the next stop, and the sale in town finishes it", async ({ context, page }) => {
  test.setTimeout(240_000);
  const profileId = await resumeAt(context, page, "farfield");
  void profileId;
  // Ray's pouch comes with three carrots from his cellar: the sale at the end needs them.
  expect((await context.request.post("/api/stackacres/actions", { data: { action: "claim-starter-seeds" } })).ok()).toBe(true);
  await openFarm(page, "/games/stackacres");

  // On the Homestead, he waits at the east gate for the way to the Far Field.
  await expect(banner(page)).toContainText("east gate to the Far Field", { timeout: 30_000 });
  await expect.poll(async () => (await rayAt(page))?.x ?? 0, { timeout: 60_000 }).toBeGreaterThan(960);

  // Through it, he is already there ahead of him.
  await place(page, "empire", { x: 40, y: 240 });
  await expect.poll(async () => Math.round((await rayAt(page))?.x ?? 0), { timeout: 15_000 }).toBe(160);
  await walkToRay(page);
  await expect(dialog(page)).toContainText("This is the Far Field", { timeout: 30_000 });
  await dialog(page).getByRole("button", { name: "Next" }).click();
  await dialog(page).getByRole("button", { name: "Okay" }).click();

  // Back on the Homestead, he is at the west gate for the way to town.
  await expect(banner(page)).toContainText("west bridge to Town Square");
  await place(page, "homestead", { x: 900, y: 480 });
  await expect.poll(async () => Math.round((await rayAt(page))?.x ?? 0), { timeout: 15_000 }).toBe(40);

  // In town he stands by Iris, and the walk-through waits for a sale.
  await place(page, "city", { x: 896, y: 448 });
  await expect.poll(async () => Math.round((await rayAt(page))?.x ?? 0), { timeout: 15_000 }).toBe(467);
  await walkToRay(page);
  await expect(dialog(page)).toContainText("Three folks here buy what you grow", { timeout: 30_000 });
  await dialog(page).getByRole("button", { name: "Next" }).click();
  await dialog(page).getByRole("button", { name: "Got it" }).click();
  await expect(banner(page)).toContainText("Tap Iris and sell a carrot.");

  await tapTownPerson(page, "iris");
  const store = page.getByRole("dialog", { name: "General Store" });
  await expect(store).toBeVisible();
  await store.getByRole("button", { name: "Sell 1" }).first().click();
  await store.getByRole("button", { name: "Close" }).click();
  await expect(banner(page)).toContainText("Follow Ray to the Market.", { timeout: 30_000 });
});

/**
 * Every other spec here skips the opening, so none of them caught Ray wandering off when it ended: the walk-through
 * asked for him while the opening still had him, was refused, and never asked again. The banner then said "Walk over
 * to Ray" for good. This plays the opening out and waits for him to speak.
 */
test("Ray speaks after the opening has played out, and does not wander off", async ({ context, page }) => {
  test.setTimeout(150_000);
  await admitFarmer(context);
  await page.addInitScript(() => window.localStorage.setItem("sa-ray-welcomed", "1"));
  await page.goto("/games/stackacres?opening=1&tutorial=1");
  await page.getByRole("button", { name: "Play", exact: true }).click({ timeout: 30_000 });
  await expect(page.locator(".sa-opening")).toBeVisible({ timeout: 30_000 });
  await expect(page.locator(".sa-opening")).toHaveCount(0, { timeout: 180_000 });

  await expect(dialog(page)).toContainText("Let me show you how this place works", { timeout: 40_000 });
  // He is standing at his stop, not somewhere on his round.
  const ray = await rayAt(page);
  expect(Math.hypot((ray?.x ?? 0) - 452, (ray?.y ?? 0) - 322)).toBeLessThan(40);
});
