import { expect, test } from "./fixtures";
import { admitGuest, openSave, setGold, unlockAdmin } from "./farm";

test.use({ viewport: { width: 844, height: 390 } });

/** A server that refuses the silo must not be asked again on every tick of the farm clock. */
test("a refused Feed Silo run is not repeated every second", async ({ context, page }) => {
  await admitGuest(context);
  await unlockAdmin(context.request);
  const view = await (await context.request.get("/api/stackacres")).json();
  await setGold(context.request, view.profile, 400_000);
  expect((await context.request.post("/api/stackacres/actions", { data: { action: "stock", stock: "cattle" } })).ok()).toBe(true);

  let asked = 0;
  await page.route("**/api/stackacres/actions", async (route) => {
    if ((route.request().postDataJSON() as { action?: string }).action !== "run-silo") return route.continue();
    asked += 1;
    await route.fulfill({ status: 500, contentType: "application/json", body: JSON.stringify({ error: "no" }) });
  });
  // A farm that owns a silo and has a hungry animal, as it opens.
  await page.route(/\/api\/stackacres(\?.*)?$/, async (route) => {
    const response = await route.fetch();
    const body = await response.json();
    const past = new Date(Date.now() - 60_000).toISOString();
    body.units = body.units?.map((unit: Record<string, unknown>) => ({ ...unit, state: "hungry", hungryAt: past }));
    body.machines = [{ id: "silo", kind: "feed_silo", status: "idle", startedAt: null, readyAt: null, recipeId: null, autoFeedsLeft: 48 }];
    await route.fulfill({ response, json: body });
  });

  await openSave(page, { hour: 9 });
  await expect.poll(() => asked, { timeout: 30_000 }).toBeGreaterThan(0);
  await page.waitForTimeout(8_000);
  expect(asked).toBe(1);
});
