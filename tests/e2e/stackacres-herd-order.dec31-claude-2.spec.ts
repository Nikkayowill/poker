/** Lifting and setting down in quick succession, putting a dog back, and a round-up cut short by the gate. */

import { admitGuest, enterFarm, exitOf, setGold, standAt, tapSettledWorld } from "./farm";
import { expect, test, type BrowserContext, type Page } from "./fixtures";

const T = 16;
const A = { tx: 40, ty: 32 };
const B = { tx: 41, ty: 32 };
const C = { tx: 42, ty: 32 };
const middle = (at: { tx: number; ty: number }) => ({ x: at.tx * T + T / 2, y: at.ty * T + T / 2 });
const PHONE = { width: 844, height: 390 };

interface FarmView {
  units: { id: string; stock: string; mapTx: number | null }[];
  guardDogs: { tx: number; ty: number }[];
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
  await act(context, { action: "place-animal", unitId: units.find((unit) => unit.stock === "pig")!.id, ...A });
}

async function openFarm(page: Page, size: { width: number; height: number }) {
  await page.addInitScript(() => {
    window.localStorage.setItem("sa-ray-welcomed", "1");
    HTMLMediaElement.prototype.play = () => Promise.resolve();
  });
  await enterFarm(page);
  await page.setViewportSize(size);
}

async function fromAnimals(page: Page, name: RegExp) {
  await page.getByRole("button", { name: "More", exact: true }).click();
  await page.locator('[data-label="Animals"]').click();
  await page.getByRole("button", { name }).click();
}

for (const size of [PHONE, { width: 568, height: 320 }]) {
  test.describe(`${size.width}x${size.height}`, () => {
    test.use({ viewport: PHONE });

    test("an animal lifted and set down at once stays down when the lift is slow", async ({ context, page }) => {
      await admit(context);
      await openFarm(page, size);
      await standAt(page, "homestead", { x: middle(B).x, y: middle(B).y + 48 });
      await fromAnimals(page, /Move animals/);
      const sent: string[] = [];
      await page.route("**/api/stackacres/actions", async (route) => {
        const { action } = route.request().postDataJSON() as { action: string };
        if (action === "pick-up-animal") await new Promise((resolve) => setTimeout(resolve, 2_000));
        sent.push(action);
        await route.continue();
      });
      await tapSettledWorld(page, middle(A));
      await tapSettledWorld(page, middle(C));
      await expect.poll(() => sent.length, { timeout: 10_000 }).toBe(2);
      await page.waitForTimeout(1_000);
      expect((await read(context)).units[0]!.mapTx).toBe(C.tx);
      expect(sent).toEqual(["pick-up-animal", "place-animal"]);
    });

    test("tapping a dog in hand puts it back where it stands", async ({ context, page }) => {
      await admit(context);
      await act(context, { action: "buy-dog", ...B });
      await openFarm(page, size);
      await standAt(page, "homestead", { x: middle(B).x, y: middle(B).y + 48 });
      await fromAnimals(page, /Move animals/);
      const bar = page.getByRole("toolbar", { name: "Herd" });
      await tapSettledWorld(page, middle(B));
      await expect(bar).toContainText("set your dog down");
      await tapSettledWorld(page, middle(B));
      await expect(bar).toContainText("Tap an animal or your dog", { timeout: 3_000 });
      expect((await read(context)).guardDogs).toEqual([expect.objectContaining(B)]);
    });

    test("walking through the gate ends the round-up", async ({ context, page }, testInfo) => {
      await admit(context);
      await openFarm(page, size);
      const gate = exitOf("homestead", "empire");
      await standAt(page, "homestead", { x: gate.x - 30, y: gate.y + gate.h / 2 });
      await fromAnimals(page, /Round up/);
      const bar = page.getByRole("toolbar", { name: "Round-up" });
      await expect(bar).toBeVisible();
      await page.keyboard.down("ArrowRight");
      await expect(page.locator(".sa-empire-hud")).toBeVisible({ timeout: 15_000 });
      await page.keyboard.up("ArrowRight");
      await page.waitForTimeout(1_000);
      await page.screenshot({ path: testInfo.outputPath("through-the-gate.png") });
      await expect(bar).toBeHidden({ timeout: 2_000 });
    });
  });
}
