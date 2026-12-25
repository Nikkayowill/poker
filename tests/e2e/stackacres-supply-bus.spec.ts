import { expect, test, type BrowserContext, type Page } from "./fixtures";
import {  } from "./farm";

/**
 * The supply bus: it parks on the street below the market square on every third game day between its arrival and departure
 * hours, and tapping it opens its load sheet. Loading and paying are the server's, and covered in
 * lib/server/stackacres-supply-bus-service.test.ts.
 */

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
  expect((await context.request.post("/api/admin/session", { data: { secret: "playwright-admin-secret" } })).ok()).toBe(true);
  const access = await context.request.post("/api/admin/stackacres-access", { data: { profileId: profile.id, allowed: true } });
  expect(access.ok()).toBe(true);
  // The first-visit tour would sit over the map; it is its own spec's business.
  expect((await context.request.post("/api/profile/onboarding")).ok()).toBe(true);
  await setUp?.(profile.id);
  await page.addInitScript(() => {
    HTMLMediaElement.prototype.play = () => Promise.resolve();
    try {
      window.localStorage.setItem("sa-ray-welcomed", "1");
    } catch {
      // Blocked storage: Ray's welcome would show, and no tap here goes near it.
    }
  });
  await page.goto("/games/stackacres");
  await page.getByRole("button", { name: "Play", exact: true }).click();
  await page.getByRole("button", { name: "Open farm save 1" }).click();
  await page.waitForFunction(() => "__stackacres" in window, null, { timeout: 60_000 });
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
  await page.evaluate(() => (window as unknown as Handle).__stackacres.scene.placeFarmer("city", { x: 744, y: 596 }));
  await expect.poll(() => page.evaluate(() => (window as unknown as Handle).__stackacres.scene.travelling), { timeout: 10_000 }).toBe(false);
  await page.waitForTimeout(600);
}

test("the bus is at the market square on a bus day and tapping it opens the load sheet", async ({ context, page }) => {
  // The bus only runs once the Market is the farmer's.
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
  const at = await page.evaluate(() => (window as unknown as Handle).__stackacres.scene.clientPointFor(744, 626));
  await page.mouse.click(at.x, at.y);
  await expect(page.getByRole("dialog", { name: "The supply bus" })).toHaveCount(0);
});
