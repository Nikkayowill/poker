/** A dog in hand is put away when the player leaves the Homestead, and a refused Settle says why. */

import { admitGuest, enterFarm, exitOf, setGold, standAt, tapSettledWorld } from "./farm";
import { expect, test, type BrowserContext, type Page } from "./fixtures";

const T = 16;
const SPOT = { tx: 40, ty: 32 };
const middle = (at: { tx: number; ty: number }) => ({ x: at.tx * T + T / 2, y: at.ty * T + T / 2 });
const PHONE = { width: 844, height: 390 };

interface FarmView {
  units: { id: string; stock: string; mapTx: number | null; mapTy: number | null }[];
  guardDogs: { tx: number; ty: number }[];
  profile: { goldBalance: number };
}

async function act(context: BrowserContext, data: Record<string, unknown>): Promise<FarmView> {
  const response = await context.request.post("/api/stackacres/actions", { data });
  expect(response.ok(), `${String(data.action)}: ${response.status()} ${await response.text()}`).toBe(true);
  return (await response.json()) as FarmView;
}

const read = async (context: BrowserContext) => (await (await context.request.get("/api/stackacres")).json()) as FarmView;

async function admit(context: BrowserContext) {
  const id = await admitGuest(context);
  const { profile } = (await (await context.request.post("/api/profile")).json()) as { profile: { goldBalance: number } };
  await setGold(context.request, { id, goldBalance: profile.goldBalance }, 400_000);
  const { units } = await act(context, { action: "buy-stock", stock: "pig" });
  await act(context, { action: "place-animal", unitId: units.find((unit) => unit.stock === "pig")!.id, ...SPOT });
}

async function openFarm(page: Page, size: { width: number; height: number }) {
  await page.addInitScript(() => {
    window.localStorage.setItem("sa-ray-welcomed", "1");
    HTMLMediaElement.prototype.play = () => Promise.resolve();
  });
  await enterFarm(page);
  await page.setViewportSize(size);
}

const areaName = (page: Page) =>
  page.evaluate(() => {
    const { scene } = (window as unknown as { __stackacres: { scene: { travelling: boolean; areaName: string } } }).__stackacres;
    return scene.travelling ? "" : scene.areaName;
  });

for (const size of [PHONE, { width: 568, height: 320 }]) {
  test.describe(`${size.width}x${size.height}`, () => {
    test.use({ viewport: PHONE });

    test("a dog about to be bought is put away on the way to the Far Field", async ({ context, page }, testInfo) => {
      await admit(context);
      await openFarm(page, size);
      const gate = exitOf("homestead", "empire");
      await standAt(page, "homestead", { x: gate.x - 30, y: gate.y + gate.h / 2 });
      await page.getByRole("button", { name: "More", exact: true }).click();
      await page.locator('[data-label="Animals"]').click();
      await page.getByRole("button", { name: /dog/i }).first().click({ timeout: 10_000 });
      const bar = page.getByRole("toolbar", { name: "Herd" });
      await expect(bar).toContainText("buy a dog");
      const before = await read(context);

      await page.keyboard.down("ArrowRight");
      await expect.poll(() => areaName(page), { timeout: 15_000 }).toBe("empire");
      await page.keyboard.up("ArrowRight");
      await page.waitForTimeout(500);
      await page.screenshot({ path: testInfo.outputPath("far-field.png") });
      await standAt(page, "empire", { x: middle(SPOT).x, y: middle(SPOT).y + 40 });
      await tapSettledWorld(page, middle({ tx: SPOT.tx + 1, ty: SPOT.ty }));
      await page.waitForTimeout(1500);

      const after = await read(context);
      expect(after.guardDogs).toEqual([]);
      expect(after.profile.goldBalance).toBe(before.profile.goldBalance);
      await expect(bar).toBeHidden();
    });

    test("a refused Settle says why, and moves nobody", async ({ context, page }, testInfo) => {
      await admit(context);
      await openFarm(page, size);
      await standAt(page, "homestead", { x: middle(SPOT).x, y: middle(SPOT).y + 60 });
      const before = (await read(context)).units;
      await page.getByRole("button", { name: "More", exact: true }).click();
      await page.locator('[data-label="Animals"]').click();
      await page.getByRole("button", { name: /Round up/ }).click();
      const bar = page.getByRole("toolbar", { name: "Round-up" });
      await expect(bar).toBeVisible();
      // Sent on aimed off the yard, so the server itself refuses it.
      await page.route("**/api/stackacres/actions", async (route) => {
        const body = route.request().postDataJSON() as { action: string; moves?: { unitId: string }[] };
        if (body.action !== "settle-herd") return route.continue();
        await route.continue({ postData: JSON.stringify({ ...body, moves: body.moves!.map((move) => ({ ...move, tx: 0, ty: 0 })) }) });
      });
      const answered = page.waitForResponse((response) => response.request().postData()?.includes("settle-herd") ?? false);
      await bar.getByRole("button", { name: "Settle" }).click();
      expect((await answered).status()).toBe(409);
      const why = page.getByText("There's no clear ground here for them.");
      await expect(why).toBeVisible({ timeout: 2_000 });
      await page.screenshot({ path: testInfo.outputPath("refused-settle.png") });
      const box = (await why.boundingBox())!;
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(size.width);
      await expect(bar).toBeHidden();
      expect((await read(context)).units.map(({ id, mapTx, mapTy }) => ({ id, mapTx, mapTy }))).toEqual(before.map(({ id, mapTx, mapTy }) => ({ id, mapTx, mapTy })));
    });
  });
}
