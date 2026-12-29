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

test("the journal opens on Today and keeps all five destinations available", async ({ context, page }) => {
  await openStackAcres(context, page);
  await page.getByRole("button", { name: /^Farm Journal/ }).click();
  const sheet = page.getByRole("dialog", { name: "Farm Journal" });
  await expect(sheet.locator(".sa-journal-now-line")).toBeVisible();
  for (const [width, height] of [[667, 375], [932, 430], [1280, 720]]) {
    await page.setViewportSize({ width, height });
    for (const name of ["Today", "Milestones", "Opportunities", "Town Board", "Skills"]) {
      const tab = sheet.getByRole("tab", { name });
      await expect(tab).toBeInViewport({ ratio: 1 });
      await tab.click();
      if (process.env.FJ_CAPTURE && name === "Today") await page.screenshot({ path: `/tmp/fj-${width}.png` });
      await expect(sheet.getByRole("tabpanel", { name })).toBeVisible();
      await expect(sheet.getByRole("button", { name: "Close", exact: true })).toBeInViewport();
    }
    await page.keyboard.press("Home");
    await expect(sheet.getByRole("tab", { name: "Today" })).toHaveAttribute("aria-selected", "true");
  }
});

test("the sheet says what filled up while the player was away", async ({ context, page }) => {
  await openStackAcres(context, page);
  await page.getByRole("button", { name: /^Farm Journal/ }).click();
  const sheet = page.getByRole("dialog", { name: "Farm Journal" });
  await expect(sheet).toBeVisible();

  // A farm with nothing built still has things regrowing, which is the whole
  // point: the return loop starts on day one, not at the Farm Kitchen.
  const waiting = sheet.locator(".sa-journal-waiting > li");
  await expect(waiting.filter({ hasText: "The trees" })).toContainText(/(\d+) of \1 ready/);
  await expect(waiting.filter({ hasText: "The bushes" })).toContainText(/(\d+) of \1 ready/);
  // The Mine is gone from the world, so the journal must not wait on it.
  await expect(waiting.filter({ hasText: "The Mine" })).toHaveCount(0);
});

test("the sheet shows both tracks: the buildings and the reach", async ({ context, page }) => {
  await openStackAcres(context, page);
  await page.getByRole("button", { name: /^Farm Journal/ }).click();
  const sheet = page.getByRole("dialog", { name: "Farm Journal" });
  await expect(sheet).toBeVisible();

  await sheet.getByRole("tab", { name: "Opportunities" }).click();
  await sheet.getByText("Bake bread", { exact: true }).click();
  const mill = sheet.locator("details[open] ul > li").first();
  await expect(mill).toContainText("in the Workshop");
  await expect(mill).toContainText("0 / 15 Wood");
  await expect(mill).toContainText("Chop the trees by the workshop and the house");
  await expect(mill).toContainText("Opens Corn and Green Bean seeds");

  // The expansion track, which had no surface at all before this sheet.
  await sheet.getByRole("tab", { name: "Milestones" }).click();
  await expect(sheet).toContainText("Standing 1 of 6");
  for (const flag of [
    "Break ground in the Crop Fields",
    "Fill an order for the town",
    "Buy a Sheep Pen",
    "Raise the Greenhouse",
    "Buy a Cattle Pen",
  ]) {
    await expect(sheet.locator("#sa-journal-reach + ul")).toContainText(flag);
  }
  // No remaining traveler is pinned to a flag any more (all three are
  // milestone-gated) -- Knight Arthur left with the six removed districts
  // (lib/stackacres/story/travelers.ts's own header), so no reach step
  // shows a "Brings" line now.
  await expect(sheet.locator("#sa-journal-reach + ul")).not.toContainText("Brings");
  // The first acre prices the Crop Fields, and a sheep prices the Fold.
  await expect(sheet.locator("#sa-journal-reach + ul")).toContainText("300 Gold + 15 Wood + 5 Stone");
  await expect(sheet.locator("#sa-journal-reach + ul")).toContainText("8,500 Gold");
  await expect(sheet.locator("#sa-journal-reach + ul")).not.toContainText("Not open yet");
});
