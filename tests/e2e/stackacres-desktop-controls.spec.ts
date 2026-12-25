import { expect, test, type Page } from "./fixtures";
import { grassRun, standAt } from "./farm";

type FarmWindow = Window & { __stackacres: { scene: {
  farmerPoint(): { x: number; y: number };
  placeFarmer(area: string, at: { x: number; y: number }): void;
  clientPointFor(x: number, y: number): { x: number; y: number };
  frontMark: { x: number; y: number; visible: boolean } | null;
} } };
const position = (page: Page) => page.evaluate(() => (window as unknown as FarmWindow).__stackacres.scene.farmerPoint());

test("desktop controls move, stop, rebind and mark the square ahead", async ({ context, page }, testInfo) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const { profile } = await (await context.request.post("/api/profile")).json();
  expect((await context.request.post("/api/admin/session", { data: { secret: "playwright-admin-secret" } })).ok()).toBe(true);
  expect((await context.request.post("/api/admin/stackacres-access", { data: { profileId: profile.id, allowed: true } })).ok()).toBe(true);
  await page.addInitScript(() => localStorage.setItem("sa-ray-welcomed", "1"));
  await page.goto("/games/stackacres");
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await page.getByRole("button", { name: "Move up: W", exact: true }).click();
  await page.keyboard.press("i");
  await expect(page.getByRole("button", { name: "Move up: I", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Close settings", exact: true }).click();
  await page.reload();
  await page.getByRole("button", { name: "Play", exact: true }).click();
  await page.getByRole("button", { name: /Open farm save 1|Start a new farm in save slot 1/ }).click();
  await page.waitForFunction(() => !!(window as unknown as FarmWindow).__stackacres);
  await expect(page.locator(".sa-play-screen")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Controls settings", exact: true })).toBeVisible();
  await page.evaluate(() => (window as unknown as FarmWindow).__stackacres.scene.placeFarmer("homestead", { x: 496, y: 344 }));
  const start = await position(page);
  await page.keyboard.down("ArrowDown");
  await expect.poll(async () => (await position(page)).y).toBeGreaterThan(start.y + 8);
  await page.keyboard.up("ArrowDown");
  const stopped = await position(page);
  await page.waitForTimeout(150);
  expect(await position(page)).toEqual(stopped);
  await page.keyboard.down("i");
  await expect.poll(async () => (await position(page)).y).toBeLessThan(stopped.y - 5);
  await page.evaluate(() => window.dispatchEvent(new Event("blur")));
  await page.keyboard.up("i");
  const blurred = await position(page);
  await page.waitForTimeout(150);
  expect(await position(page)).toEqual(blurred);

  const down = page.getByRole("button", { name: "Move down", exact: true });
  await down.hover();
  await page.mouse.down();
  await expect.poll(async () => (await position(page)).y).toBeGreaterThan(blurred.y + 5);
  await page.mouse.up();
  const released = await position(page);
  await page.waitForTimeout(150);
  expect(await position(page)).toEqual(released);

  await page.getByRole("button", { name: "Controls settings", exact: true }).click();
  await expect(page.getByRole("button", { name: "Move up: I", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Move up: I", exact: true }).click();
  await page.keyboard.press("a");
  await expect(page.getByRole("status").filter({ hasText: "already assigned" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog", { name: "Controls settings" })).toBeVisible();
  await page.keyboard.press("ArrowDown");
  expect(await position(page)).toEqual(released);
  await page.getByRole("button", { name: "Reset controls", exact: true }).click();
  await expect(page.getByRole("button", { name: "Move up: W", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Close controls settings" }).click();

  await page.screenshot({ path: testInfo.outputPath("desktop-controls.png") });
  // Standing on grass, the white corners mark the square in front of him, which is the one Use works.
  const [grass] = grassRun(1, { tx: 29, ty: 31 });
  const centre = { x: grass!.tx * 16 + 8, y: grass!.ty * 16 + 8 };
  await standAt(page, "homestead", { x: centre.x, y: centre.y - 16 });
  await expect.poll(() => page.evaluate(() => {
    const mark = (window as unknown as FarmWindow).__stackacres.scene.frontMark;
    return mark?.visible ? { x: mark.x, y: mark.y } : null;
  })).not.toBeNull();
});


test.describe("mobile landscape controls", () => {
  test.use({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true });
  test("keeps the touch joystick without the desktop pad", async ({ context, page }) => {
    const { profile } = await (await context.request.post("/api/profile")).json();
    expect((await context.request.post("/api/admin/session", { data: { secret: "playwright-admin-secret" } })).ok()).toBe(true);
    expect((await context.request.post("/api/admin/stackacres-access", { data: { profileId: profile.id, allowed: true } })).ok()).toBe(true);
    await page.addInitScript(() => localStorage.setItem("sa-ray-welcomed", "1"));
    await page.goto("/games/stackacres");
    await page.getByRole("button", { name: "Play", exact: true }).tap();
    await page.getByRole("button", { name: /Open farm save 1|Start a new farm in save slot 1/ }).tap();
    await page.waitForFunction(() => !!(window as unknown as FarmWindow).__stackacres);
    await expect(page.locator(".sa-play-screen")).toHaveCount(0);
    await expect(page.locator(".sa-joystick")).toBeVisible();
    await expect(page.getByRole("button", { name: "Controls settings", exact: true })).toBeHidden();
    await expect(page.getByRole("button", { name: "Move up", exact: true })).toBeHidden();
  });
});
