import { expect, test, type BrowserContext } from "./fixtures";
import { admitGuest, openSave, tapCounter } from "./farm";

/**
 * Hank at the sale barn (lib/stackacres/sale-barn.ts) sells feeder pigs and calves, and ships the farm's
 * ready hogs and steers back to market by weight. Cloned from stackacres-town-buyers.spec.ts.
 */

const farm = async (context: BrowserContext) =>
  (await (await context.request.get("/api/stackacres")).json()) as {
    profile: { goldBalance: number };
    units: { stock: string }[];
  };

test("Hank sells a feeder pig, and has nothing to ship until it's grown", async ({ context, page }) => {
  await admitGuest(context);
  const before = await farm(context);
  expect(before.profile.goldBalance).toBeGreaterThanOrEqual(250);
  expect(before.units.filter((unit) => unit.stock === "hog")).toHaveLength(0);

  // A hog is never bought outright, and there is nothing ready to ship yet.
  const outright = await context.request.post("/api/stackacres/actions", { data: { action: "buy-stock", stock: "hog" } });
  expect(outright.ok()).toBe(false);
  const early = await context.request.post("/api/stackacres/actions", { data: { action: "ship-livestock" } });
  expect(early.status()).toBe(409);

  await openSave(page, { hour: 11 });
  await tapCounter(page, "salebarn", "salebarn-counter");
  const saleBarn = page.getByRole("dialog", { name: "Sale Barn" });
  await expect(saleBarn).toBeVisible();
  await expect(saleBarn.getByRole("button", { name: "Ship to market" })).toBeDisabled();

  await saleBarn.getByRole("button", { name: "Buy a feeder pig" }).click();
  await expect(saleBarn.getByRole("status")).toContainText("Your feeder pig is on its way home.");
  await expect
    .poll(async () => (await farm(context)).units.filter((unit) => unit.stock === "hog").length, { timeout: 10_000 })
    .toBe(1);
  expect((await farm(context)).profile.goldBalance).toBe(before.profile.goldBalance - 250);
  await expect(saleBarn).toContainText("You have 1 of 3 hogs.");
  await expect(saleBarn).toContainText("Nothing is ready yet.");
});
