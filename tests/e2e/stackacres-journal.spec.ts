import { expect, test, type BrowserContext, type Page } from "./fixtures";
import { grassRun } from "./farm";
import { mapToSoilTile } from "@/lib/stackacres/hoeable";

/**
 * The Journal: the one sheet that answers "what now, and why does it matter",
 *
 * Three blocks. The top line is the reactive one, so it is checked against a
 * farm state the test sets up rather than against a fixed string: a brand new
 * farm with Gold and no Wood has to be told about the Wood, and the same line
 * has to be on the chip without opening anything.
 */

test.use({ viewport: { width: 932, height: 430 } });

/** Gets one crop into the ground so the farm is past the seed cues and on to its first building. A truly
 *  empty farm is told to sow or to see Cora instead (stackacres-seed-seller.spec.ts). */
async function plantOneCrop(context: BrowserContext) {
  const act = (data: Record<string, unknown>) => context.request.post("/api/stackacres/actions", { data });
  expect((await act({ action: "buy-seed", crop: "carrot", quantity: 1 })).ok()).toBe(true);
  // Begin the day first, or opening the page starts it and the watered bed is dry again.
  expect((await act({ action: "begin-day" })).ok()).toBe(true);
  const [grass] = grassRun(1);
  const bed = mapToSoilTile(grass!.tx, grass!.ty);
  expect((await act({ action: "place-soil-tile", ...bed })).ok()).toBe(true);
  expect((await act({ action: "stock", stock: "carrot", ...bed })).ok()).toBe(true);
  // A seed starts dry, and a dry bed is its own cue, so water it.
  const farm = (await (await context.request.get("/api/stackacres")).json()) as { units: { id: string }[] };
  expect((await act({ action: "water", unitId: farm.units[0].id })).ok()).toBe(true);
}

async function openStackAcres(context: BrowserContext, page: Page) {
  const { profile } = (await (await context.request.post("/api/profile")).json()) as {
    profile: { id: string; goldBalance: number };
  };
  expect((await context.request.post("/api/admin/session", { data: { secret: "playwright-admin-secret" } })).ok()).toBe(true);
  expect(
    (await context.request.post("/api/admin/stackacres-access", { data: { profileId: profile.id, allowed: true } })).ok(),
  ).toBe(true);
  expect(
    (await context.request.post("/api/admin/gold/adjust", { data: { profileId: profile.id, delta: 20_000 - profile.goldBalance } })).ok(),
  ).toBe(true);
  await plantOneCrop(context);
  await page.addInitScript(() => window.localStorage.setItem("sa-ray-welcomed", "1"));
  await page.goto("/games/stackacres");
  await page.getByRole("button", { name: "Play", exact: true }).click({ timeout: 15_000 });
  await page.getByRole("button", { name: "Open farm save 1" }).click({ timeout: 15_000 });
  await page.waitForFunction(() => Boolean((window as unknown as { __stackacres?: unknown }).__stackacres));
  await page.waitForTimeout(1500);
}

/** At this viewport height the HUD is in its tight-landscape tier, so the
 *  Journal chip lives behind the "More" drawer instead of sitting inline. */
async function openMore(page: Page) {
  await page.getByRole("button", { name: "More" }).click();
}

test("the chip's title and the sheet's line are the same line", async ({ context, page }) => {
  await openStackAcres(context, page);
  await openMore(page);

  const chip = page.getByTitle(/^Chapter 1/);
  await expect(chip).toHaveAccessibleName(/Objectives.*Feed Grinder.*Wood/);
  const title = (await chip.getAttribute("title")) ?? "";
  const line = title.split(": ").slice(1).join(": ");
  expect(line).toContain("Feed Grinder");
  expect(line).toContain("Wood");

  await chip.click();
  const sheet = page.getByRole("dialog", { name: "Objectives" });
  await expect(sheet).toBeVisible();
  await expect(sheet.locator(".sa-journal-now-line")).toContainText(line);
});

test("the sheet says what filled up while the player was away", async ({ context, page }) => {
  await openStackAcres(context, page);
  await openMore(page);
  await page.getByTitle(/^Chapter 1/).click();
  const sheet = page.getByRole("dialog", { name: "Objectives" });
  await expect(sheet).toBeVisible();

  // A farm with nothing built still has things regrowing, which is the whole
  // point: the return loop starts on day one, not at the Farm Kitchen.
  await sheet.getByRole("tab", { name: "On the farm" }).click();
  const waiting = sheet.locator(".sa-journal-waiting > li");
  await expect(waiting.filter({ hasText: "The trees" })).toContainText(/(\d+) of \1 ready/);
  await expect(waiting.filter({ hasText: "The bushes" })).toContainText(/(\d+) of \1 ready/);
  // The Mine is gone from the world, so the journal must not wait on it.
  await expect(waiting.filter({ hasText: "The Mine" })).toHaveCount(0);
});

test("the sheet shows both tracks: the buildings and the reach", async ({ context, page }) => {
  await openStackAcres(context, page);
  await openMore(page);
  await page.getByTitle(/^Chapter 1/).click();
  const sheet = page.getByRole("dialog", { name: "Objectives" });
  await expect(sheet).toBeVisible();

  // The production track: every chapter, and the Mill's real cost, where
  // it goes up, where the Wood comes from and what it opens.
  await sheet.getByRole("tab", { name: "Chapters" }).click();
  for (const title of ["Bread", "Stew", "Fresh Greens", "Feed the Herd"]) {
    await expect(sheet.getByRole("heading", { name: title })).toBeVisible();
  }
  // Chapter 1's first step. Locate it by position, not by the word "Mill".
  const mill = sheet.locator(".sa-goals-list > li").first().locator("ul > li").first();
  await expect(mill).toContainText("in the Workshop");
  await expect(mill).toContainText("0 / 15 Wood");
  await expect(mill).toContainText("Chop the trees by the workshop and the house");
  await expect(mill).toContainText("Opens Corn and Green Bean seeds");

  // The expansion track, which had no surface at all before this sheet.
  await sheet.getByRole("tab", { name: "Town" }).click();
  await expect(sheet).toContainText("Standing 1 of 6");
  for (const flag of [
    "Break ground in the Crop Fields",
    "Fill an order for the town",
    "Buy a Sheep Pen",
    "Raise the Greenhouse",
    "Buy a Cattle Pen",
  ]) {
    await expect(sheet.locator(".sa-journal-reach")).toContainText(flag);
  }
  // No remaining traveler is pinned to a flag any more (all three are
  // milestone-gated) -- Knight Arthur left with the six removed districts
  // (lib/stackacres/story/travelers.ts's own header), so no reach step
  // shows a "Brings" line now.
  await expect(sheet.locator(".sa-journal-reach")).not.toContainText("Brings");
  // The first acre prices the Crop Fields, and a sheep prices the Fold.
  await expect(sheet.locator(".sa-journal-reach")).toContainText("300 Gold + 15 Wood + 5 Stone");
  await expect(sheet.locator(".sa-journal-reach")).toContainText("8,500 Gold");
  await expect(sheet.locator(".sa-journal-reach")).not.toContainText("Not open yet");
});

test("farm menu and objectives stay navigable on landscape phones and desktop", async ({ context, page }) => {
  await openStackAcres(context, page);
  for (const [width, height] of [[667, 375], [1280, 800]] as const) {
    await page.setViewportSize({ width, height });
    await expect(page.locator(".sa-energy strong")).toHaveText(/^\d+%$/);
    await openMore(page);
    if (height < 500) {
      const menu = page.locator(".sa-hud-more-popover");
      await menu.locator(".sa-water").click();
      await menu.getByRole("button", { name: /Farm sound/ }).click();
      await expect(menu).toBeVisible();
    }
    await page.getByTitle(/^Chapter 1/).click();
    const sheet = page.getByRole("dialog", { name: "Objectives" });
    await expect(sheet.getByRole("tab", { name: "Next up" })).toHaveAttribute("aria-selected", "true");
    await expect(sheet.getByTestId("first-days")).toBeHidden();
    await sheet.getByText("First days checklist").click();
    await expect(sheet.getByTestId("first-days")).toBeVisible();
    await sheet.getByRole("button", { name: /Chapter 1 of 4/ }).click();
    for (const name of ["Chapters", "Farm Board", "On the farm", "Skills", "Town", "Next up"]) {
      await sheet.getByRole("tab", { name }).click();
      const panel = sheet.getByRole("tabpanel");
      await expect(panel).toHaveAccessibleName(new RegExp(name));
      expect(await panel.evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
      await panel.evaluate(el => { el.scrollTop = el.scrollHeight; });
      await expect(sheet.getByRole("button", { name: "Close" })).toBeInViewport();
    }
    await sheet.getByRole("button", { name: "Close" }).click();
    await expect(page.locator(".sa-hud-more-popover")).toBeHidden();
  }
});
