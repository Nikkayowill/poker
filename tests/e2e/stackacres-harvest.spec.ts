import { expect, test } from "./fixtures";
import { admitWithGold, doorOf, enterFarm, propCentre, standAt, unlockAdmin } from "./farm";

const BARN_DOOR = doorOf("homestead", "barn");
const BARN_COUNTER = propCentre("barn", "barn");
const WALK_MS = 4_000;

async function tapWorld(page: import("@playwright/test").Page, at: { x: number; y: number }) {
  const point = await page.evaluate(
    (target) =>
      (
        window as unknown as { __stackacres: { scene: { clientPointFor: (x: number, y: number) => { x: number; y: number } } } }
      ).__stackacres.scene.clientPointFor(target.x, target.y),
    at,
  );
  await page.mouse.click(point.x, point.y);
}

test("StackAcres runs on Gold alone: seeding debits it, and the sell/exchange actions are gone", async ({
  browser,
}) => {
  const adminContext = await browser.newContext();
  const farmerContext = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  try {
    await unlockAdmin(adminContext.request);

    await admitWithGold(farmerContext, adminContext.request, 100_000);
    const api = farmerContext.request;

    const opened = await api.get("/api/stackacres");
    expect(opened.ok()).toBe(true);
    const view = (await opened.json()) as {
      units: unknown[];
      upkeep: { plots: number; fee: number; due: number };
      inventory: Record<string, number>;
      exchange?: unknown;
      bushels?: unknown;
    };
    expect(view.units).toEqual([]);
    expect(view.upkeep).toMatchObject({ plots: 3, fee: 0, due: 0 });
    expect(view.exchange).toBeUndefined();
    expect(view.bushels).toBeUndefined();
    expect(view.inventory).toEqual({});

    const before = (await (await api.get("/api/profile")).json()) as {
      profile: { goldBalance: number };
    };
    const seeded = await api.post("/api/stackacres/actions", {
      data: { action: "buy-seed", crop: "carrot", quantity: 1 },
    });
    expect(seeded.ok()).toBe(true);
    const after = (await seeded.json()) as { profile: { goldBalance: number } };
    expect(after.profile.goldBalance).toBeLessThan(before.profile.goldBalance);

    const hen = await api.post("/api/stackacres/actions", { data: { action: "stock", stock: "hen" } });
    expect(hen.status()).toBe(409);

    const cow = await api.post("/api/stackacres/actions", {
      data: { action: "stock", stock: "cattle" },
    });
    expect(cow.status()).toBe(200);
    const cowFarm = (await cow.json()) as { units: { stock: string; mapTx: number | null }[] };
    expect(cowFarm.units.find((unit) => unit.stock === "cattle")?.mapTx).toBeNull();

    const exchanged = await api.post("/api/stackacres/actions", { data: { action: "exchange", bushels: 10 } });
    expect(exchanged.status()).toBe(400);

    const nothing = await api.post("/api/stackacres/actions", {
      data: { action: "sell", buyer: "general-store", item: "eggs", quantity: 1, key: crypto.randomUUID() },
    });
    expect(nothing.status()).toBe(409);
    expect((await nothing.json()) as { error?: string }).toMatchObject({ error: "Not enough on hand." });

    const early = await api.post("/api/stackacres/actions", { data: { action: "collect" } });
    expect(early.status()).toBe(409);
    expect((await early.json()) as { error?: string }).toMatchObject({
      error: "Nothing is ready yet.",
    });
  } finally {
    await farmerContext.close();
    await adminContext.close();
  }
});

test("the farm screen keeps one purse, hides the Harvest key until something is ready, and prices feed in Gold", async ({
  browser,
}) => {
  const adminContext = await browser.newContext();
  const farmerContext = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  try {
    await unlockAdmin(adminContext.request);
    await admitWithGold(farmerContext, adminContext.request, 100_000);
    await farmerContext.request.post("/api/stackacres/actions", {
      data: { action: "stock", stock: "hen" },
    });

    const page = await farmerContext.newPage();
    await page.addInitScript(() => window.localStorage.setItem("sa-ray-welcomed", "1"));
    await enterFarm(page);
    await page.waitForTimeout(1500);

    // The purse the farm used to carry is gone; the app's own Gold wallet is
    // the only balance in the HUD now.
    await expect(page.locator(".sa-purse")).toHaveCount(0);
    await expect(page.locator(".sa-theme .gold-balance").first()).toBeVisible();

    await standAt(page, "homestead", { x: BARN_DOOR.x, y: BARN_DOOR.y + 56 });
    await page.waitForTimeout(800);
    await tapWorld(page, BARN_DOOR);
    await page.waitForTimeout(WALK_MS);
    await tapWorld(page, BARN_COUNTER);
    await page.waitForTimeout(WALK_MS);
    const sheet = page.getByRole("dialog", { name: "Supply store" });
    await expect(sheet).toBeVisible();

    await sheet.getByRole("tab", { name: "Feed" }).click();
    // A price is a coin badge and a number (`StoreCost`), not the words
    // "96 Gold" it used to spell out.
    await expect(sheet.locator(".sa-stock-card", { hasText: "Feed Sack" }).locator(".sa-store-cost").first()).toHaveText("96");
    await expect(sheet.getByText(/Exchange window/i)).toHaveCount(0);
    await expect(sheet.getByText(/Bushels/i)).toHaveCount(0);
  } finally {
    await farmerContext.close();
    await adminContext.close();
  }
});
