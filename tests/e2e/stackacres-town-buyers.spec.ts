import { expect, test, type BrowserContext } from "./fixtures";
import { must } from "./stackacres-api";
import { standAt, tapWorld, admitGuest, openSave, tapCounter, tapSeedStall } from "./farm";

const farm = async (context: BrowserContext) =>
  (await (await context.request.get("/api/stackacres")).json()) as {
    profile: { goldBalance: number };
    inventory: Record<string, number>;
  };

test("nobody in town buys Stone, so the farm keeps it for building", async ({ context, page }) => {
  const profileId = await admitGuest(context);
  const granted = await context.request.post("/api/admin/stackacres-items", { data: { profileId, item: "stone", delta: 3 } });
  expect(granted.ok()).toBe(true);

  for (const buyer of ["grain-elevator", "general-store", "market-booth"]) {
    const refused = await context.request.post("/api/stackacres/actions", {
      data: { action: "sell", buyer, item: "stone", quantity: 3, key: crypto.randomUUID() },
    });
    expect(refused.ok()).toBe(false);
  }
  expect((await farm(context)).inventory.stone).toBe(3);

  await openSave(page, { hour: 11 });

  await tapCounter(page, "elevator", "elevator-counter");
  const elevator = page.getByRole("dialog", { name: "Grain Elevator" });
  await expect(elevator).toBeVisible();
  await expect(elevator).toContainText("Nothing on hand that the grain elevator buys.");
  await elevator.getByRole("button", { name: "Close" }).click();
  await expect(elevator).toHaveCount(0);

  await tapCounter(page, "generalstore", "generalstore-counter");
  const store = page.getByRole("dialog", { name: "General Store" });
  await expect(store).toBeVisible();
  await expect(store.getByRole("tab", { name: "Sell" })).toHaveCount(0);
  await expect(store.locator(".sa-stock-card", { hasText: "Stone" })).toHaveCount(0);
});

test("both sell keys keep their words inside them on a sideways phone", async ({ context, page }) => {
  await page.setViewportSize({ width: 844, height: 390 });
  const profileId = await admitGuest(context);
  for (const [item, delta] of [["wood", 5], ["trout", 12], ["bluegill", 3]] as const) {
    const granted = await context.request.post("/api/admin/stackacres-items", { data: { profileId, item, delta } });
    expect(granted.ok()).toBe(true);
  }
  await must(context, { action: "selling-license" });
  await must(context, { action: "build-market-booth" });
  await openSave(page, { hour: 11 });
  await standAt(page, "city", { x: 824, y: 728 });
  await tapWorld(page, { x: 824, y: 694 });
  const store = page.getByRole("dialog", { name: "Market Booth" });
  await expect(store.getByRole("button", { name: /^Sell all 12/ })).toBeVisible();
  const cut = await store.getByRole("button", { name: /^Sell (1|all)/ })
    .evaluateAll((all) => all.filter((key) => key.scrollWidth > key.clientWidth + 1 || key.clientWidth < 70).length);
  expect(cut).toBe(0);
});

test("seeds and feed can be bought on a small phone without scrolling", async ({ context, page }) => {
  await page.setViewportSize({ width: 667, height: 375 });
  await admitGuest(context);
  await openSave(page, { hour: 11 });
  await tapSeedStall(page);
  const stall = page.getByRole("dialog", { name: "Seed seller" });
  await expect(stall.getByRole("button", { name: /^Buy 1,/ }).first()).toBeInViewport({ ratio: 1 });
  await stall.getByRole("button", { name: "Close", exact: true }).click();
  await tapCounter(page, "generalstore", "generalstore-counter");
  const store = page.getByRole("dialog", { name: "General Store" });
  await store.getByRole("tab", { name: "Feed" }).or(store.getByRole("button", { name: "Feed", exact: true })).first().click();
  await expect(store.getByRole("button", { name: /^Buy 1,/ })).toBeInViewport({ ratio: 1 });
});

test("Hank at the sale barn sells young stock and buys it back", async ({ context, page }) => {
  await admitGuest(context);
  await openSave(page, { hour: 11 });
  await tapCounter(page, "salebarn", "salebarn-counter");
  const saleBarn = page.getByRole("dialog", { name: "Sale Barn" });
  await expect(saleBarn).toBeVisible();
  await expect(saleBarn).toContainText("Buy one young, raise it fat, and sell it back here by weight.");
  await page.setViewportSize({ width: 667, height: 375 });
  await expect(saleBarn.getByRole("button", { name: "Buy a feeder pig" }), "in view on a small phone without scrolling").toBeInViewport({ ratio: 1 });
});

test("a sale that names no buyer is refused", async ({ context }) => {
  await admitGuest(context);
  const response = await context.request.post("/api/stackacres/actions", {
    data: { action: "sell", item: "eggs", quantity: 1, key: crypto.randomUUID() },
  });
  expect(response.status()).toBe(400);
});
