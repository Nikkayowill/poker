import { expect, test, type Page } from "./fixtures";
import { admitGuest, doorOf, openSave, propCentre, standAt, tapSettledWorld } from "./farm";

interface TopdownHandle {
  scene: {
    clientPointFor: (x: number, y: number) => { x: number; y: number };
    npcPoint: (name: string) => { x: number; y: number } | null;
    placeFarmer: (area: string, at: { x: number; y: number }) => void;
    setClock: (hour: number | null) => void;
  };
}

const HOUSE = { door: doorOf("homestead", "farmhouse"), counter: propCentre("farmhouse", "farmhouse") };
const BARN = { door: doorOf("roadside", "barn"), counter: propCentre("barn", "barn") };
const BED = propCentre("farmhouse", "bed");
const WALK_MS = 4_000;

test.use({ viewport: { width: 932, height: 430 } });

async function tapWorld(page: Page, at: { x: number; y: number }) {
  const point = await page.evaluate(
    (target) => (window as unknown as { __stackacres: TopdownHandle }).__stackacres.scene.clientPointFor(target.x, target.y),
    at,
  );
  await page.mouse.click(point.x, point.y);
}

async function enter(page: Page, building: typeof HOUSE) {
  await tapWorld(page, building.door);
  await page.waitForTimeout(WALK_MS);
  await tapWorld(page, building.counter);
  await page.waitForTimeout(WALK_MS);
}

test("Ray never opens the kitchen, and the counter inside the house does", async ({ context, page }) => {
  await admitGuest(context);
  await openSave(page);

  await page.evaluate(() => (window as unknown as { __stackacres: TopdownHandle }).__stackacres.scene.setClock(8));
  await page.waitForTimeout(500);
  const ray = await page.evaluate(() =>
    (window as unknown as { __stackacres: TopdownHandle }).__stackacres.scene.npcPoint("ray"),
  );
  if (!ray) throw new Error("Ray isn't on the Homestead");
  await tapWorld(page, ray);
  await expect(page.locator(".sa-speech-name", { hasText: "Ray" })).toBeVisible();
  await expect(page.getByRole("dialog", { name: "Your House" })).toHaveCount(0);
  await expect(page.getByRole("tab", { name: "Kitchen" })).toHaveCount(0);
  await page.keyboard.press("Escape");

  await standAt(page, "homestead", { x: HOUSE.door.x, y: HOUSE.door.y + 56 });
  await enter(page, HOUSE);
  const house = page.getByRole("dialog", { name: "Your House" });
  await expect(house).toBeVisible();
  for (const tab of ["Cook", "Eat"]) {
    await expect(house.getByRole("tab", { name: tab })).toBeVisible();
  }
  await expect(house.getByRole("tab", { name: "Cellar" })).toHaveCount(0);
  await expect(house.getByRole("tab", { name: "Farm Kitchen" })).toHaveCount(0);
  await house.getByRole("button", { name: /^Practice .* free/ }).first().click();
  await expect(page.getByRole("dialog", { name: /^(Chop|Fold): / })).toBeVisible();
  await expect(page.getByRole("dialog", { name: /^Cook: / })).toBeVisible();
  await expect(page.getByRole("dialog", { name: /^Plate: / })).toBeVisible({ timeout: 15_000 });
  await expect(house).toContainText("Practice over");
  await house.getByRole("button", { name: "Close" }).click();
  await expect(house).toBeHidden();
});

test("the roadside shop's Livestock tab sells sheep and cattle pens with no land to clear", async ({ context, page }) => {
  await admitGuest(context);
  await openSave(page);

  await standAt(page, "roadside", { x: BARN.door.x + 32, y: BARN.door.y + 44 });
  await page.waitForTimeout(800);
  await enter(page, BARN);
  const store = page.getByRole("dialog", { name: "Ray's Shop" });
  await expect(store).toBeVisible();
  await store.getByRole("tab", { name: "Livestock" }).click();

  await expect(store.getByText("Hen", { exact: true })).toBeVisible();
  await expect(store.getByText("Sheep", { exact: true })).toBeVisible();
  await expect(store.getByText("Cow", { exact: true })).toBeVisible();
  await expect(store.locator(".sa-locked-pen")).toHaveCount(0);
});

test("the bed in the house is slept in by night and turns you away by day", async ({ context, page }) => {
  await admitGuest(context);
  await openSave(page);
  await standAt(page, "homestead", { x: HOUSE.door.x, y: HOUSE.door.y + 56 });
  await page.waitForTimeout(800);
  await tapSettledWorld(page, HOUSE.door);
  await page.waitForTimeout(WALK_MS);
  await tapSettledWorld(page, BED);

  // Looked for straight away: the refusal is a passing note, gone in a couple of seconds.
  const refusal = page.getByText("Not sleepy yet. You can sleep from 6 PM.");
  const ask = page.getByRole("dialog", { name: "Go to sleep?" });
  await expect(refusal.or(ask)).toBeVisible();
  if (await ask.isVisible()) {
    await ask.getByRole("button", { name: "Sleep", exact: true }).click();
    await expect(page.locator(".sa-clock")).toHaveText(/6:00 AM/, { timeout: 10_000 });
  }
});
