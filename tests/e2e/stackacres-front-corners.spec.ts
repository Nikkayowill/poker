import { expect, test, type BrowserContext, type Page } from "./fixtures";

test.use({ hasTouch: true });

/** The white corners sit on the square he faces only while the adaptive toolkit has something to do there. */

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

// In the yard, south of the house.
const YARD_START = { x: 456, y: 496 };

async function openFarm(context: BrowserContext, page: Page) {
  const profileResponse = await context.request.post("/api/profile");
  expect(profileResponse.ok()).toBe(true);
  const { profile } = (await profileResponse.json()) as { profile: { id: string } };
  expect((await context.request.post("/api/admin/session", { data: { secret: "playwright-admin-secret" } })).ok()).toBe(true);
  const access = await context.request.post("/api/admin/stackacres-access", { data: { profileId: profile.id, allowed: true } });
  expect(access.ok()).toBe(true);
  expect((await context.request.post("/api/profile/onboarding")).ok()).toBe(true);
  await page.addInitScript(() => {
    HTMLMediaElement.prototype.play = () => Promise.resolve();
    try {
      window.localStorage.setItem("sa-ray-welcomed", "1");
    } catch {
      // Blocked storage: Ray's welcome would show, and nothing here goes near it.
    }
  });
  await page.goto("/games/stackacres");
  await page.getByRole("button", { name: "Play", exact: true }).click();
  await page.getByRole("button", { name: "Open farm save 1" }).click();
  await page.waitForFunction(() => "__stackacres" in window, null, { timeout: 60_000 });
}

const markVisible = (page: Page) =>
  page.evaluate(() => (window as unknown as Handle).__stackacres.scene.frontMark?.visible ?? false);

test("the action button updates the facing tile corners on a touch screen", async ({ context, page }) => {
  await page.setViewportSize({ width: 844, height: 390 });
  await openFarm(context, page);
  await page.evaluate(() => { (window as unknown as Handle).__stackacres.scene.facing = "up"; });
  await page.evaluate((at) => (window as unknown as Handle).__stackacres.scene.placeFarmer("homestead", at), { x: 888, y: 568 });
  // Do not call setSmartHighlight: the real React prop must reach the scene.
  await expect(page.locator(".sa-use-key")).toHaveAttribute("data-smart", "Pick");
  await expect(page.locator(".sa-use-key")).not.toHaveClass(/is-away/);
  await expect.poll(() => markVisible(page)).toBe(true);

  await page.evaluate(() => (window as unknown as Handle).__stackacres.scene.placeFarmer("homestead", { x: 456, y: 496 }));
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

  // Walk one square over; the marker moves with the facing square.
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
