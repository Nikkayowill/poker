import { expect, test, type BrowserContext, type Page } from "./fixtures";
import { tapTownPerson } from "./town-people";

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
  await expect(banner(page)).toContainText("2 of 10");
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

/** Picks the walk-through up at a saved step, the way a reload does, so a spec need not play the steps before it. */
async function resumeAt(context: BrowserContext, page: Page, step: number) {
  const { profile } = (await (await context.request.post("/api/profile")).json()) as { profile: { id: string } };
  expect((await context.request.post("/api/admin/session", { data: { secret: ADMIN_SECRET } })).ok()).toBe(true);
  expect(
    (await context.request.post("/api/admin/stackacres-access", { data: { profileId: profile.id, allowed: true } })).ok(),
  ).toBe(true);
  await page.addInitScript(
    ([id, at]) => window.localStorage.setItem(`stackacres-tutorial:${id}`, JSON.stringify({ step: at, phase: "arrive", page: 0 })),
    [profile.id, step] as const,
  );
  return profile.id;
}

const place = (page: Page, area: string, at: { x: number; y: number }) =>
  page.evaluate(
    ([where, point]) => (window as unknown as { __stackacres: { scene: { placeFarmer: (a: string, p: unknown) => Promise<void> } } }).__stackacres.scene.placeFarmer(where as string, point),
    [area, at] as const,
  );

test("Ray waits at each gate, then at the next stop, and the sale in town finishes it", async ({ context, page }) => {
  test.setTimeout(240_000);
  const profileId = await resumeAt(context, page, 6);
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
  test.setTimeout(300_000);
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
