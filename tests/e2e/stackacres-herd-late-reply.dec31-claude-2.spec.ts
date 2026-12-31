/** A herd placement answered late: what the player chose in the meantime stands. */

import { admitGuest, enterFarm, roadSquare, setGold, standAt, tapSettledWorld } from "./farm";
import { expect, test, type BrowserContext, type Page, type Route } from "./fixtures";

const T = 16;
const A = { tx: 40, ty: 32 };
const B = { tx: 41, ty: 32 };
const C = { tx: 42, ty: 32 };
const middle = (at: { tx: number; ty: number }) => ({ x: at.tx * T + T / 2, y: at.ty * T + T / 2 });

interface Unit { id: string; stock: string; mapTx: number | null }

async function act(context: BrowserContext, data: Record<string, unknown>): Promise<{ units: Unit[] }> {
  const response = await context.request.post("/api/stackacres/actions", { data });
  expect(response.ok(), `${String(data.action)}: ${response.status()} ${await response.text()}`).toBe(true);
  return (await response.json()) as { units: Unit[] };
}

async function units(context: BrowserContext): Promise<Unit[]> {
  return ((await (await context.request.get("/api/stackacres")).json()) as { units: Unit[] }).units;
}

async function admit(context: BrowserContext) {
  const id = await admitGuest(context);
  const { profile } = (await (await context.request.post("/api/profile")).json()) as { profile: { goldBalance: number } };
  await setGold(context.request, { id, goldBalance: profile.goldBalance }, 400_000);
}

/** Holds the next placement, then sends it on aimed at the road so the server itself refuses it. */
async function holdPlacement(page: Page): Promise<() => Promise<void>> {
  let held: Route | null = null;
  await page.route("**/api/stackacres/actions", async (route) => {
    const body = route.request().postDataJSON() as { action: string };
    if (held === null && body.action === "place-animal") held = route;
    else await route.continue();
  });
  return async () => {
    await expect.poll(() => held !== null).toBe(true);
    const route = held as unknown as Route;
    const answered = page.waitForResponse((response) => response.request() === route.request());
    await route.continue({ postData: JSON.stringify({ ...route.request().postDataJSON(), ...roadSquare() }) });
    expect((await answered).status()).toBe(400);
    await page.waitForTimeout(500);
  };
}

async function openFarm(page: Page, size: { width: number; height: number }) {
  await page.addInitScript(() => {
    window.localStorage.setItem("sa-ray-welcomed", "1");
    HTMLMediaElement.prototype.play = () => Promise.resolve();
  });
  await enterFarm(page);
  await page.setViewportSize(size);
  await standAt(page, "homestead", { x: middle(B).x, y: middle(B).y + 48 });
}

async function tapSquare(page: Page, at: { tx: number; ty: number }) {
  await tapSettledWorld(page, middle(at));
}

const PHONE = { width: 844, height: 390 };

for (const size of [{ width: 844, height: 390 }, { width: 568, height: 320 }]) {
  test.describe(`${size.width}x${size.height}`, () => {
    test.use({ viewport: PHONE });

    test("Done stays done when the refusal arrives afterwards", async ({ context, page }, testInfo) => {
      await admit(context);
      await act(context, { action: "buy-stock", stock: "pig" });
      await openFarm(page, size);
      const bar = page.getByRole("toolbar", { name: "Herd" });
      await expect(bar).toContainText("set down your sheep.");
      const answer = await holdPlacement(page);
      await tapSquare(page, A);
      await bar.getByRole("button", { name: "Done" }).click();
      await expect(bar).toBeHidden();
      await answer();
      await page.screenshot({ path: testInfo.outputPath("after-done.png") });
      await expect(bar).toBeHidden();
      expect((await units(context))[0]!.mapTx).toBeNull();
    });

    test("an animal picked up since keeps the hand", async ({ context, page }, testInfo) => {
      await admit(context);
      const sheep = (await act(context, { action: "buy-stock", stock: "pig" })).units.find((unit) => unit.stock === "pig")!;
      await act(context, { action: "place-animal", unitId: sheep.id, ...B });
      const cow = (await act(context, { action: "buy-stock", stock: "cattle" })).units.find((unit) => unit.stock === "cattle")!;
      await openFarm(page, size);
      const bar = page.getByRole("toolbar", { name: "Herd" });
      await expect(bar).toContainText("set down your cow.");
      const answer = await holdPlacement(page);
      await tapSquare(page, A);
      await tapSquare(page, B);
      await expect(bar).toContainText("set down your sheep.");
      await answer();
      await page.screenshot({ path: testInfo.outputPath("after-late-refusal.png") });
      await tapSquare(page, C);
      await expect.poll(async () => (await units(context)).filter((unit) => unit.mapTx === C.tx).map((unit) => unit.id)).toEqual([sheep.id]);
      expect((await units(context)).find((unit) => unit.id === cow.id)!.mapTx).toBeNull();
    });
  });
}
