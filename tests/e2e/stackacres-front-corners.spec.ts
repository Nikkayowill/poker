import { expect, test, type BrowserContext, type Page } from "./fixtures";
import { enterFarm, grantAccess, roadSquare, unlockAdmin } from "./farm";

test.use({ hasTouch: true });

interface TopdownHandle {
  scene: {
    placeFarmer: (area: string, at: { x: number; y: number }) => Promise<void>;
    facing: "up" | "down" | "left" | "right";
    setSmartHighlight: (on: boolean) => void;
    frontMark: { type: string; visible: boolean; x: number; y: number } | null;
    farmerTile: () => { tx: number; ty: number };
  };
}

type Handle = { __stackacres: TopdownHandle };

// Bare road with nothing in reach, so the action button has nothing to offer.
const ROAD = roadSquare();
const CLEAR_ROAD = { x: ROAD.tx * 16 + 8, y: ROAD.ty * 16 + 8 };
const YARD_START = { x: 456, y: 496 };

async function openFarm(context: BrowserContext, page: Page) {
  const profileResponse = await context.request.post("/api/profile");
  expect(profileResponse.ok()).toBe(true);
  const { profile } = (await profileResponse.json()) as { profile: { id: string } };
  await unlockAdmin(context.request);
  await grantAccess(context.request, profile.id);
  expect((await context.request.post("/api/profile/onboarding")).ok()).toBe(true);
  await page.addInitScript(() => {
    HTMLMediaElement.prototype.play = () => Promise.resolve();
    try {
      window.localStorage.setItem("sa-ray-welcomed", "1");
    } catch {
    }
  });
  await enterFarm(page);
}

const markVisible = (page: Page) =>
  page.evaluate(() => (window as unknown as Handle).__stackacres.scene.frontMark?.visible ?? false);

test("the action button updates the facing tile corners on a touch screen", async ({ context, page }) => {
  await page.setViewportSize({ width: 844, height: 390 });
  await openFarm(context, page);
  await page.evaluate(() => { (window as unknown as Handle).__stackacres.scene.facing = "up"; });
  await page.evaluate((at) => (window as unknown as Handle).__stackacres.scene.placeFarmer("homestead", at), { x: 888, y: 568 });
  await expect(page.locator(".sa-use-key")).toHaveAttribute("data-smart", "Pick");
  await expect(page.locator(".sa-use-key")).not.toHaveClass(/is-away/);
  await expect.poll(() => markVisible(page)).toBe(true);

  await page.evaluate((at) => (window as unknown as Handle).__stackacres.scene.placeFarmer("homestead", at), CLEAR_ROAD);
  await expect(page.locator(".sa-use-key")).toHaveClass(/is-away/);
  await expect.poll(() => markVisible(page)).toBe(false);

  await page.evaluate((at) => (window as unknown as Handle).__stackacres.scene.placeFarmer("homestead", at), { x: 888, y: 568 });
  await expect(page.locator(".sa-use-key")).toHaveAttribute("data-smart", "Pick");
  await expect(page.locator(".sa-use-key")).not.toHaveClass(/is-away/);
  await expect.poll(() => markVisible(page)).toBe(true);
});

test("the corner markers show only while the toolkit has an action, and follow the facing square", async ({ context, page }) => {
  await openFarm(context, page);
  await page.evaluate((at) => (window as unknown as Handle).__stackacres.scene.placeFarmer("homestead", at), YARD_START);
  await page.waitForTimeout(500);

  await page.evaluate(() => (window as unknown as Handle).__stackacres.scene.setSmartHighlight(false));
  await expect.poll(() => markVisible(page)).toBe(false);

  await page.evaluate(() => (window as unknown as Handle).__stackacres.scene.setSmartHighlight(true));
  await expect.poll(() => markVisible(page)).toBe(true);
  // Drawn as bold corners (a graphics object), not the faint picture it used to be.
  expect(await page.evaluate(() => (window as unknown as Handle).__stackacres.scene.frontMark?.type)).toBe("Graphics");
  const first = await page.evaluate(() => {
    const mark = (window as unknown as Handle).__stackacres.scene.frontMark;
    return mark ? { x: mark.x, y: mark.y } : null;
  });

  await page.evaluate(() => (window as unknown as Handle).__stackacres.scene.placeFarmer("homestead", { x: 488, y: 496 }));
  await expect.poll(async () => {
    const at = await page.evaluate(() => {
      const mark = (window as unknown as Handle).__stackacres.scene.frontMark;
      return mark ? { x: mark.x, y: mark.y } : null;
    });
    return at !== null && first !== null && (at.x !== first.x || at.y !== first.y);
  }).toBe(true);

  await page.evaluate(() => (window as unknown as Handle).__stackacres.scene.setSmartHighlight(false));
  await expect.poll(() => markVisible(page)).toBe(false);
});
