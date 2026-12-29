import { expect, test, type BrowserContext, type Page } from "./fixtures";
import { enterFarm, grantAccess, unlockAdmin } from "./farm";

interface TopdownHandle {
  scene: {
    placeFarmer: (area: string, at: { x: number; y: number }) => Promise<void>;
    setClock: (hour: number | null) => void;
    setDaySource: (source: () => number) => void;
    clientPointFor: (x: number, y: number) => { x: number; y: number };
    npcSprites: Map<string, { sprite: { visible: boolean } }>;
    travelling: boolean;
  };
}

type Handle = { __stackacres: TopdownHandle };

async function openFarm(context: BrowserContext, page: Page, setUp?: (profileId: string) => Promise<void>) {
  const profileResponse = await context.request.post("/api/profile");
  expect(profileResponse.ok()).toBe(true);
  const { profile } = (await profileResponse.json()) as { profile: { id: string } };
  await unlockAdmin(context.request);
  await grantAccess(context.request, profile.id);
  expect((await context.request.post("/api/profile/onboarding")).ok()).toBe(true);
  await setUp?.(profile.id);
  await page.addInitScript(() => {
    HTMLMediaElement.prototype.play = () => Promise.resolve();
    try {
      window.localStorage.setItem("sa-ray-welcomed", "1");
    } catch {
    }
  });
  await enterFarm(page);
  await page.evaluate(() => (window as unknown as Handle).__stackacres.scene.setClock(11));
}

async function inTownOn(page: Page, day: number, hour: number) {
  await page.evaluate(
    ({ day, hour }) => {
      const { scene } = (window as unknown as Handle).__stackacres;
      scene.setDaySource(() => day);
      scene.setClock(hour);
    },
    { day, hour },
  );
  await page.evaluate(() => (window as unknown as Handle).__stackacres.scene.placeFarmer("city", { x: 1450, y: 695 }));
  await expect.poll(() => page.evaluate(() => (window as unknown as Handle).__stackacres.scene.travelling), { timeout: 10_000 }).toBe(false);
  await page.waitForTimeout(600);
}

test("the bus is at the market square on a bus day and tapping it opens the load sheet", async ({ context, page }) => {
  await openFarm(context, page, async (profileId) => {
    expect((await context.request.post("/api/admin/gold/adjust", { data: { profileId, delta: 1_000_000 } })).ok()).toBe(true);
    const taken = await context.request.post("/api/stackacres/actions", { data: { action: "grocery-take-over" } });
    expect(taken.ok(), await taken.text()).toBe(true);
  });
  await inTownOn(page, 3, 10);
  await page.screenshot({ path: "test-results/supply-bus-here.png" });

  const at = await page.evaluate(() => {
    const scene = (window as unknown as { __stackacres: { scene: {
      busRig: { front: { x: number; y: number } };
      clientPointFor: (x: number, y: number) => { x: number; y: number };
    } } }).__stackacres.scene;
    return scene.clientPointFor(scene.busRig.front.x, scene.busRig.front.y - 24);
  });
  await page.mouse.click(at.x, at.y);
  const sheet = page.getByRole("dialog", { name: "The supply bus" });
  await expect(sheet).toBeVisible();
  await expect(sheet).toContainText(/\d+ of \d+ loaded/);
  await page.screenshot({ path: "test-results/supply-bus-sheet.png" });
});

test("no bus on the days in between", async ({ context, page }) => {
  await openFarm(context, page);
  await inTownOn(page, 4, 10);
  const at = await page.evaluate(() => (window as unknown as Handle).__stackacres.scene.clientPointFor(1450, 710));
  await page.mouse.click(at.x, at.y);
  await expect(page.getByRole("dialog", { name: "The supply bus" })).toHaveCount(0);
});
