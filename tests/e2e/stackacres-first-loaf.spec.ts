import { MACHINE_CATALOGUE } from "@/lib/stackacres/machines";
import { mapToSoilTile } from "@/lib/stackacres/hoeable";
import { expect, test, type Page } from "./fixtures";
import { admitGuest, enterFarm, grassRun, openSave, standAt, tapCounter, tapSettledWorld } from "./farm";
import { advance, enableClock, grant, must, read, WHEAT_RIPENS_MS } from "./stackacres-api";

test.use({ actionTimeout: 15_000 });

// Let the server finish the run with the farm closed. Reopening syncs the UI clock too.
async function finishWhileAway(page: Page) {
  await page.goto("about:blank");
  expect((await advance(page.context(), 60_000)).ok()).toBe(true);
  await enterFarm(page);
}

test("harvest Wheat, grind Flour and bake the first Bread across visits to the same farm", async ({ context, page }) => {
  const id = await admitGuest(context);
  await enableClock(context);
  await grant(context, id, "wood", 15);
  const [stand, crop] = grassRun(2, { tx: 40, ty: 32 });
  const bed = mapToSoilTile(crop.tx, crop.ty);
  await must(context, { action: "buy-seed", crop: "wheat", quantity: 1 });
  await must(context, { action: "place-soil-tile", ...bed });
  await must(context, { action: "stock", stock: "wheat", ...bed });
  expect((await advance(context, WHEAT_RIPENS_MS)).ok()).toBe(true);

  await openSave(page);
  await standAt(page, "homestead", { x: stand.tx * 16 + 8, y: stand.ty * 16 + 8 });
  await tapSettledWorld(page, { x: crop.tx * 16 + 8, y: crop.ty * 16 + 8 });
  await expect.poll(async () => (await read(context)).inventory.wheat ?? 0).toBeGreaterThanOrEqual(3);
  const harvested = await read(context);
  expect(harvested.units).toHaveLength(0);

  // Grind the entire harvest. A critical pick can offer a second, single-batch button.
  const wheat = harvested.inventory.wheat;
  const batches = Math.floor(wheat / 3);
  const workshop = page.getByRole("dialog", { name: "The Workshop" });
  const grinder = workshop.getByRole("article").filter({ has: page.getByRole("heading", { name: "Feed Grinder" }) });
  await tapCounter(page, "workshop", "workshop");
  await workshop.getByRole("button", { name: "Goods & tools" }).click();
  await expect(workshop.locator(".sa-workshop-shelf").getByText(`${wheat} Wheat`, { exact: true })).toBeVisible();
  await workshop.getByRole("button", { name: "Machines" }).click();
  await grinder.getByRole("button", { name: /^Build/ }).click();
  const load = grinder.getByRole("button", { name: `${batches > 1 ? "Max" : "Grind"} · ${batches} Flour`, exact: true });
  await load.click();
  await grinder.getByRole("button", { name: "Turn the crank, step 1 of 4" }).click();
  await grinder.getByRole("button", { name: "Cancel" }).click();
  expect((await read(context)).inventory.wheat).toBe(wheat);
  await load.click();
  for (let step = 1; step <= 4; step++) {
    await grinder.getByRole("button", { name: `Turn the crank, step ${step} of 4` }).click();
  }
  await expect(grinder).toContainText(`Made ${batches} Flour.`);
  const grinding = await read(context);
  expect(grinding.inventory.wood ?? 0).toBe(0);
  expect(grinding.profile.goldBalance).toBe(harvested.profile.goldBalance - MACHINE_CATALOGUE.mill.placeCost);
  expect(grinding.inventory.wheat ?? 0).toBe(wheat - 3 * batches);
  expect(grinding.inventory.flour).toBe(batches);
  expect(grinding.machines).toMatchObject([{ kind: "mill", status: "idle" }]);
  await workshop.getByRole("button", { name: "Done", exact: true }).click();

  await tapCounter(page, "farmhouse", "farmhouse");
  const house = page.getByRole("dialog", { name: "Your House" });
  const oven = house.locator(".sa-kitchen-card").filter({ has: page.getByRole("heading", { name: "Oven", exact: true }) });
  await oven.getByRole("button", { name: /^Build/ }).click();
  await house.getByRole("button", { name: "Bake Bread", exact: true }).click();
  await expect(house).toContainText("Bread is in the Oven");
  const baking = await read(context);
  expect(baking.profile.goldBalance).toBe(grinding.profile.goldBalance - MACHINE_CATALOGUE.oven.placeCost);
  expect(baking.inventory.flour ?? 0).toBe(batches - 1);
  expect(baking.inventory.bread ?? 0).toBe(0);
  expect(baking.machines).toMatchObject([
    { id: grinding.machines[0].id, kind: "mill", status: "idle" },
    { kind: "oven", recipeId: "bread", unitsProcessing: 2 },
  ]);

  await finishWhileAway(page);
  await tapCounter(page, "farmhouse", "farmhouse");
  await expect(oven).toContainText("2 Bread ready");
  await oven.getByRole("button", { name: "Collect" }).click();
  await expect(page.getByRole("dialog", { name: "Bread", exact: true })).toContainText("Milestone earned");

  await enterFarm(page);
  await tapCounter(page, "farmhouse", "farmhouse");
  await house.getByRole("tab", { name: "Eat" }).click();
  await expect(house.getByRole("heading", { name: "2 Bread" })).toBeVisible();
  const reopened = await read(context);
  expect(reopened.profile.goldBalance).toBe(baking.profile.goldBalance);
  expect(reopened.inventory.bread).toBe(2);
  expect(reopened.inventory.flour ?? 0).toBe(batches - 1);
  expect(reopened.machines).toMatchObject(baking.machines.map(({ id, kind }) => ({ id, kind, status: "idle" })));
});
