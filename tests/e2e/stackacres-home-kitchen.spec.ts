import { mapToSoilTile } from "@/lib/stackacres/hoeable";
import { expect, test } from "./fixtures";
import { admitGuest, farmFixture, grassRun, openSave, setGold, tapCounter } from "./farm";
import { act, advance, enableClock, grant, read, WHEAT_RIPENS_MS } from "./stackacres-api";

test("spend the last point by hand, practice free, eat and cook another batch", async ({ page, context }) => {
  const id = await admitGuest(context);
  await enableClock(context);
  const doAction = async (data: Record<string, unknown>) => {
    expect((await act(context, data)).ok(), String(data.action)).toBe(true);
  };
  await setGold(context.request, { id, goldBalance: (await read(context)).profile.goldBalance }, 5000);
  await grant(context, id, "wood", 15);
  await grant(context, id, "bluegill", 12);
  for (const kind of ["mill", "stew_pot"]) await doAction({ action: "place-machine", kind });
  await doAction({ action: "buy-seed", crop: "wheat", quantity: 4 });
  for (const { tx, ty } of grassRun(4)) {
    const bed = mapToSoilTile(tx, ty);
    await doAction({ action: "place-soil-tile", ...bed });
    await doAction({ action: "stock", stock: "wheat", ...bed });
  }
  expect((await advance(context, WHEAT_RIPENS_MS)).ok()).toBe(true);
  await doAction({ action: "collect" });
  await doAction({ action: "process", recipe: "flour", batches: 4 });
  expect((await advance(context, 240_000)).ok()).toBe(true);
  await doAction({ action: "work" });
  await farmFixture(context, "flour-contract");

  // Spend 95 on casts and four on chopping. Leave four batches' ingredients on hand.
  for (let i = 0; i < 19; i++) {
    const response = await context.request.post("/api/stackacres/bite", {
      data: { castId: crypto.randomUUID(), water: "lake", bait: false, cast: 0.5 },
    });
    expect(response.ok()).toBe(true);
  }
  for (const nodeId of ["homestead-1", "homestead-4"]) await doAction({ action: "chop-tree", nodeId });

  await openSave(page);
  await tapCounter(page, "farmhouse", "farmhouse");
  const house = page.getByRole("dialog", { name: "Your House" });
  const fry = house.locator(".sa-kitchen-card").filter({ has: page.getByRole("heading", { name: "Fish Fry" }) });
  const energy = house.locator(".sa-house-energy strong");
  await expect(house).toBeVisible();
  await page.setViewportSize({ width: 568, height: 320 });
  await expect(energy).toHaveText("1%");
  await expect(fry.getByRole("button", { name: /batches/ })).toHaveCount(0);
  const byHand = fry.getByRole("button", { name: "Cook by hand" });
  await expect(byHand).toHaveAccessibleDescription("3 Flour left · Order covered");
  // Let the rounds expire without a press for a deterministic grade.
  await byHand.click();
  await expect(house.getByRole("status")).toHaveText("Made 1 Fish Fry! Keep practicing! You scored 0%.", { timeout: 45_000 });
  await expect(energy).toHaveText("0%");

  const practice = fry.getByRole("button", { name: "Practice free" });
  await expect(practice).toBeEnabled();
  await expect(fry).not.toHaveClass(/is-ready/);
  await expect(practice).toHaveAccessibleDescription("");
  await expect(fry).not.toContainText("Flour left");
  await expect(fry.getByRole("button", { name: "Cook Fish Fry" })).toBeDisabled();
  await practice.click();
  await expect(house.getByRole("status")).toHaveText("Practice over. You scored 0%.", { timeout: 45_000 });
  await expect(energy).toHaveText("0%");
  expect((await read(context)).inventory).toMatchObject({ fish_fry: 1, flour: 3, bluegill: 9 });

  await house.getByRole("tab", { name: "Eat" }).click();
  await house.getByRole("button", { name: "Eat · +40" }).click();
  await expect(energy).toHaveText("40%");
  await house.getByRole("tab", { name: "Cook" }).click();
  const batch = fry.getByRole("button", { name: "Cook 3 batches (−3 energy) · 3 Fish Fry" });
  await expect(batch).toHaveAccessibleDescription("0 Flour left · 2 short for town");
  await batch.scrollIntoViewIfNeeded();
  await expect(batch).toBeInViewport({ ratio: 1 });
  expect(await batch.evaluate((b) => b.scrollWidth <= b.clientWidth && b.scrollHeight <= b.clientHeight)).toBe(true);
  await batch.click();
  await expect(energy).toHaveText("37%");
  await expect.poll(async () => (await read(context)).inventory.fish_fry).toBe(3);
});
