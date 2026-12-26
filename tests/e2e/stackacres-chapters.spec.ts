import { expect, test, type BrowserContext, type Page } from "./fixtures";
import { doorOf, enterFarm, grantAccess, propCentre, setGold, standAt, unlockAdmin } from "./farm";

/** The Milestones tab and Ray's celebration when a player earns one.
 *  The sheet itself is tests/e2e/stackacres-journal.spec.ts. */

interface Handle {
  scene: {
    clientPointFor: (x: number, y: number) => { x: number; y: number };
    placeFarmer: (area: string, at: { x: number; y: number }) => void;
  };
}

/** The house is a walk-in interior: tap the building to go through the door,
 *  then tap the kitchen counter inside. See tests/e2e/stackacres-house.spec.ts. */
const HOUSE_DOOR = doorOf("homestead", "farmhouse");
const HOUSE_COUNTER = propCentre("farmhouse", "farmhouse");
const WALK_MS = 4_000;

test.use({ viewport: { width: 932, height: 430 } });

async function openStackAcres(context: BrowserContext, page: Page) {
  const { profile } = (await (await context.request.post("/api/profile")).json()) as { profile: { id: string; goldBalance: number } };
  await unlockAdmin(context.request);
  await grantAccess(context.request, profile.id);
  await setGold(context.request, profile, 20_000);
  await page.addInitScript(() => window.localStorage.setItem("sa-ray-welcomed", "1"));
  await enterAndSettle(page);
}

/** Into the farm, with a moment for the menus to catch up. */
async function enterAndSettle(page: Page) {
  await enterFarm(page);
  await page.waitForTimeout(1500);
}

async function tapWorld(page: Page, at: { x: number; y: number }) {
  const point = await page.evaluate(
    (target) => (window as unknown as { __stackacres: Handle }).__stackacres.scene.clientPointFor(target.x, target.y),
    at,
  );
  await page.mouse.click(point.x, point.y);
}

async function openHouse(page: Page) {
  await standAt(page, "homestead", { x: HOUSE_DOOR.x, y: HOUSE_DOOR.y + 56 });
  await tapWorld(page, HOUSE_DOOR);
  await page.waitForTimeout(WALK_MS);
  await tapWorld(page, HOUSE_COUNTER);
  await page.waitForTimeout(WALK_MS);
  const house = page.getByRole("dialog", { name: "Your House" });
  await expect(house).toBeVisible();
  return house;
}

async function openMore(page: Page) {
  await page.getByRole("button", { name: "More" }).click();
}

test("players can inspect any milestone first", async ({ context, page }) => {
  await openStackAcres(context, page);
  await openMore(page);
  const sheet = page.getByRole("dialog", { name: "Farm menu" });
  await sheet.getByRole("tab", { name: "Milestones" }).click();
  await expect(sheet.getByText(/in any order/)).toBeVisible();
  await expect(sheet.locator("details[open]")).toHaveCount(0);
  await sheet.getByRole("heading", { name: "Stew" }).click();
  await expect(sheet.getByText("Stew Pot", { exact: false }).first()).toBeVisible();
  await expect(sheet.getByText("Grow wheat, grind it into flour and bake bread.")).toBeHidden();
});

test("Fresh Greens can be earned before Bread without assigning a next milestone", async ({ context, page }) => {
  await openStackAcres(context, page);
  const house = await openHouse(page);
  await house.locator(".sa-kitchen-card", { hasText: "Kitchen Counter" }).getByRole("button", { name: /Build/ }).click();

  const card = page.getByRole("dialog", { name: "Fresh Greens" });
  await expect(card).toBeVisible({ timeout: 10_000 });
  await expect(card).toContainText("Milestone earned");
  await expect(card).toContainText("Opens Lettuce");
  await expect(card).not.toContainText(/chapter|next up|bread/i);
  await card.getByRole("button", { name: "Thanks, Ray" }).click();
  await expect(card).toBeHidden();
  await house.getByRole("button", { name: "Close" }).click();

  await enterAndSettle(page);
  await expect(card).toHaveCount(0);
  await openMore(page);
  await page.getByRole("button", { name: /Milestones.*1 of 4 earned/ }).click();
  const milestones = page.getByRole("tabpanel", { name: "Milestones" });
  await expect(milestones.locator("summary").filter({ hasText: "Fresh Greens" })).toContainText("Earned");
  await expect(milestones.locator("summary").filter({ hasText: "Bread" })).not.toContainText("Earned");
});
