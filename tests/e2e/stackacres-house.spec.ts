import { expect, test, type Page } from "./fixtures";
import { admitGuest, doorOf, openSave, propCentre, standAt } from "./farm";

/**
 * The player's house and Ray are two separate taps. Ray opens only his own
 * dialogue, never the kitchen. Also checks the barn's Livestock tab sells
 * every pen.
 *
 * The house, the barn and the workshop are WALK-IN interiors: a tap on the
 * building walks the farmer through its door (scene.ts's `tapAt` treats a tag
 * that matches an exit as a door), and the menu is opened by tapping the
 * counter once inside. Prop coordinates in area.json are centre-x, bottom-y,
 * which is how the outside tap and the inside tap below are worked out.
 */

interface TopdownHandle {
  scene: {
    clientPointFor: (x: number, y: number) => { x: number; y: number };
    npcPoint: (name: string) => { x: number; y: number } | null;
    placeFarmer: (area: string, at: { x: number; y: number }) => void;
    setClock: (hour: number | null) => void;
  };
}

/** The buildings on the Homestead, and the counter inside each one. */
const HOUSE = { door: doorOf("homestead", "farmhouse"), counter: propCentre("farmhouse", "farmhouse") };
const BARN = { door: doorOf("homestead", "barn"), counter: propCentre("barn", "barn") };
/** The bed in the house, by the far wall. */
const BED = propCentre("farmhouse", "bed");
/** Long enough for the walk plus the door dissolve. */
const WALK_MS = 4_000;

test.use({ viewport: { width: 932, height: 430 } });

async function tapWorld(page: Page, at: { x: number; y: number }) {
  const point = await page.evaluate(
    (target) => (window as unknown as { __stackacres: TopdownHandle }).__stackacres.scene.clientPointFor(target.x, target.y),
    at,
  );
  await page.mouse.click(point.x, point.y);
}

/** Through the door, then up to the counter. */
async function enter(page: Page, building: typeof HOUSE) {
  await tapWorld(page, building.door);
  await page.waitForTimeout(WALK_MS);
  await tapWorld(page, building.counter);
  await page.waitForTimeout(WALK_MS);
}

test("Ray never opens the kitchen, and the counter inside the house does", async ({ context, page }) => {
  await admitGuest(context);
  await openSave(page);

  // Ray, out on the Homestead, opens his own bubble and nothing else. Ray keeps a routine (lib/stackacres-td/npc-schedules.ts): at 8 he is out on the Homestead, at the well or tending the greenhouse once one stands.
  await page.evaluate(() => (window as unknown as { __stackacres: TopdownHandle }).__stackacres.scene.setClock(8));
  // A frame or two for him to be put where his day has got to.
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

  // Ray keeps a routine and can be well out on the yard by the time the farmer reaches him
  // (unlike his old fixed spot), which leaves `enter`'s fixed walk budgets too short for
  // whatever ground he happens to have covered getting there. Back at the spawn, `enter`'s
  // timings hold regardless of where the day has Ray standing.
  await standAt(page, "homestead", { x: HOUSE.door.x, y: HOUSE.door.y + 56 });
  await enter(page, HOUSE);
  const house = page.getByRole("dialog", { name: "Your House" });
  await expect(house).toBeVisible();
  for (const tab of ["Cook", "Eat"]) {
    await expect(house.getByRole("tab", { name: tab })).toBeVisible();
  }
  // The Cellar and the Farm Kitchen are retired; a new farm has nothing in a cellar to collect.
  await expect(house.getByRole("tab", { name: "Cellar" })).toHaveCount(0);
  await expect(house.getByRole("tab", { name: "Farm Kitchen" })).toHaveCount(0);
  await house.getByRole("button", { name: /^Practice .* free/ }).first().click();
  await expect(page.getByRole("dialog", { name: /^(Chop|Fold): / })).toBeVisible();
  await expect(page.getByRole("dialog", { name: /^Cook: / })).toBeVisible();
  await expect(page.getByRole("dialog", { name: /^Plate: / })).toBeVisible({ timeout: 15_000 });
  await expect(house).toContainText("Practice complete");
  await house.getByRole("button", { name: "Close" }).click();
  await expect(house).toBeHidden();
});

test("the barn's Livestock tab sells sheep and cattle pens with no land to clear", async ({ context, page }) => {
  await admitGuest(context);
  await openSave(page);

  // From the spawn the barn door sits under the Next card in the top-right corner; stood in
  // front of it, the camera has the door in the open middle of the screen.
  await standAt(page, "homestead", { x: BARN.door.x, y: BARN.door.y + 56 });
  await page.waitForTimeout(800);
  await enter(page, BARN);
  const store = page.getByRole("dialog", { name: "Supply store" });
  await expect(store).toBeVisible();
  await store.getByRole("tab", { name: "Livestock" }).click();

  await expect(store.getByText("Hen Coop")).toBeVisible();
  await expect(store.getByText("Sheep Pen")).toBeVisible();
  await expect(store.getByText("Cattle Pen")).toBeVisible();
  await expect(store.locator(".sa-locked-pen")).toHaveCount(0);
});

test("the bed in the house is slept in by night and turns you away by day", async ({ context, page }) => {
  await admitGuest(context);
  await openSave(page);
  await tapWorld(page, HOUSE.door);
  await page.waitForTimeout(WALK_MS);
  await tapWorld(page, BED);
  await page.waitForTimeout(WALK_MS);

  // A game day is 20 minutes, so the test can land at any hour: by day the bed says when it can be slept in,
  // from 6 PM it asks first. Both mean the bed was reached and heard.
  const refusal = page.getByText("Not sleepy yet. You can sleep from 6 PM.");
  const ask = page.getByRole("dialog", { name: "Go to sleep?" });
  await expect(refusal.or(ask)).toBeVisible();
  if (await ask.isVisible()) {
    await ask.getByRole("button", { name: "Sleep", exact: true }).click();
    await expect(page.locator(".sa-clock")).toHaveText(/6:00 AM/, { timeout: 10_000 });
  }
});
