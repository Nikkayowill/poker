import { expect, test } from "./fixtures";
import { admitGuest, openSave, propCentre, standAt, tapWorld } from "./farm";

test.use({ viewport: { width: 932, height: 430 } });

test("an owner can order produce on the phone and stop recurring orders", async ({ context, page }) => {
  await admitGuest(context);
  const cookies = (await context.cookies()).filter(cookie => cookie.path === "/api/admin");
  await context.addCookies(cookies.map(cookie => ({ ...cookie, path: "/api/dev" })));
  const chrono = "/api/dev/chrono-delorean";
  test.skip(!(await context.request.get(chrono)).ok(), "CHRONO_DELOREAN_MODE=1 is needed for till earnings");
  const taken = await context.request.post("/api/stackacres/actions", { data: { action: "grocery-take-over" } });
  expect(taken.ok()).toBe(true);
  expect((await context.request.post(chrono, { data: { op: "advance", deltaMs: 7_200_000 } })).ok()).toBe(true);
  await openSave(page, { hour: 11 });
  await page.locator(".sa-clock").click();
  await expect(page.getByRole("region", { name: "Regional forecast" })).toContainText("High Meadows");
  await page.getByRole("button", { name: "Close forecast" }).click();
  await standAt(page, "grocery", { x: 344, y: 264 });
  await expect(page.getByRole("button", { name: "Arrange", exact: true })).toBeVisible();
  await tapWorld(page, propCentre("grocery", "desk"));
  await page.getByRole("tab", { name: "Stock" }).click({ timeout: 12000 });
  const orders = page.getByRole("region", { name: "Regional orders" });
  await orders.getByLabel("Produce").selectOption("tomato");
  await orders.getByRole("combobox", { name: /^Supplier/ }).selectOption("coast");
  await orders.getByLabel("Units").selectOption("2");
  await orders.getByRole("checkbox").check();
  await orders.getByRole("button", { name: /Order for/ }).click();
  await expect(orders).toContainText("2 × Tomato");
  await orders.getByRole("button", { name: /Stop reordering/ }).click();
  await expect(orders).toContainText("Reordering stopped");
  await expect(orders).toContainText("Due in");
  expect(await orders.evaluate(node => node.scrollWidth <= node.clientWidth)).toBe(true);
});
