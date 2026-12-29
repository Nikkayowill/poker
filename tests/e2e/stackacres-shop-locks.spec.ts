import { expect, test, type APIRequestContext } from "./fixtures";
import { admitWithGold, doorOf, enterFarm, propCentre, standAt, unlockAdmin } from "./farm";

const BARN_DOOR = doorOf("roadside", "barn");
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

async function goldOf(api: APIRequestContext): Promise<number> {
  const read = (await (await api.get("/api/profile")).json()) as {
    profile: { goldBalance: number };
  };
  return read.profile.goldBalance;
}

test("Ray refuses a locked row over HTTP, not just in the browser", async ({ browser }) => {
  const adminContext = await browser.newContext();
  const farmerContext = await browser.newContext();
  try {
    await unlockAdmin(adminContext.request);

    await admitWithGold(farmerContext, adminContext.request, 5_000_000);
    const api = farmerContext.request;
    const before = await goldOf(api);

    const bulk = await api.post("/api/stackacres/actions", {
      data: { action: "buy-feed", itemId: "bulk_shipment", quantity: 1 },
    });
    expect(bulk.status()).toBe(409);
    expect((await bulk.json()) as { error?: string }).toMatchObject({
      error: "Ray won't sell you a Bulk Shipment yet. Requires: Rent or buy a Sheep.",
    });

    const rung = await api.post("/api/stackacres/actions", { data: { action: "upgrade-tool" } });
    expect(rung.status()).toBe(409);
    expect(((await rung.json()) as { error?: string }).error).toContain("Iron Shovel");

    // Nothing moved. Refused before the debit, so there is no refund that
    // could have quietly gone wrong.
    expect(await goldOf(api)).toBe(before);
    const view = (await (await api.get("/api/stackacres")).json()) as {
      feed: number;
      tool: string;
    };
    expect(view.feed).toBe(0);
    expect(view.tool).toBe("trowel");

    const sack = await api.post("/api/stackacres/actions", {
      data: { action: "buy-feed", itemId: "feed_sack", quantity: 1 },
    });
    expect(sack.ok()).toBe(true);
    expect(await goldOf(api)).toBe(before - 96);
  } finally {
    await farmerContext.close();
    await adminContext.close();
  }
});

test("the supply store shows a locked row greyed, named and told what it wants", async ({
  browser,
}) => {
  const adminContext = await browser.newContext();
  const farmerContext = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  try {
    await unlockAdmin(adminContext.request);
    await admitWithGold(farmerContext, adminContext.request, 5_000_000);

    const page = await farmerContext.newPage();
    await page.addInitScript(() => window.localStorage.setItem("sa-ray-welcomed", "1"));
    await enterFarm(page);
    await page.waitForTimeout(1500);

    await page.waitForFunction(() => Boolean((window as unknown as { __stackacres?: unknown }).__stackacres));
    await page.waitForTimeout(1500);
    await standAt(page, "roadside", { x: BARN_DOOR.x + 32, y: BARN_DOOR.y + 44 });
    await page.waitForTimeout(800);
    await tapWorld(page, BARN_DOOR);
    await page.waitForTimeout(WALK_MS);
    await tapWorld(page, BARN_COUNTER);
    await page.waitForTimeout(WALK_MS);
    const sheet = page.getByRole("dialog", { name: "Ray's Shop" });
    await expect(sheet).toBeVisible();

    await sheet.getByRole("tab", { name: "Feed" }).click();

    // The Bulk Shipment is still ON the shelf. Hiding it would make the
    // progression invisible: a row that is simply missing looks like a bug,
    // and teaches nothing about what to go and do next.
    const bulk = sheet.locator(".sa-stock-card", { hasText: "Bulk Shipment" });
    await expect(bulk).toBeVisible();
    await expect(bulk).toHaveClass(/is-locked/);
    await expect(bulk.getByText("Requires: Rent or buy a Sheep")).toBeVisible();
    await expect(bulk.locator(".sa-store-cost").first()).toHaveText("280");
    await expect(bulk.getByRole("button", { name: "Locked" })).toBeDisabled();

    const sack = sheet.locator(".sa-stock-card", { hasText: "Feed Sack" });
    await expect(sack).not.toHaveClass(/is-locked/);
    await expect(sack.getByRole("button", { name: /^Buy 1,/ })).toBeEnabled();

    await sheet.getByRole("tab", { name: "Tools" }).click();
    const rung = sheet.locator(".sa-stock-card", { hasText: "Iron Shovel" });
    await expect(rung).toHaveClass(/is-locked/);
    await expect(rung.getByText(/Requires 1 farm milestone \(0 done\)/)).toBeVisible();
    await expect(rung.getByText(/Next: Dig a bed on cleared land beyond the Homestead yard/)).toBeVisible();
    await expect(rung.getByRole("button", { name: "Locked" })).toBeDisabled();
  } finally {
    await farmerContext.close();
    await adminContext.close();
  }
});
