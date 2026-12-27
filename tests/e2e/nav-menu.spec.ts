import { expect, test, type Page } from "./fixtures";

async function enterLobby(page: Page) {
  await page.goto("/");
  await page.getByRole("button", { name: "Play as guest" }).click();
  await expect(trigger(page)).toBeVisible();
}

async function openLobby(page: Page) {
  await enterLobby(page);
  await expect(page.locator(".hub-grid")).toBeVisible();
  await expect(page.locator(".app-menu-player-name")).toBeVisible();
  await expect(page.locator(".hub-head h1")).toContainText("Pick your game");
  await expect(page.locator(".hub-head .lobby-kicker")).not.toBeEmpty();
}

const trigger = (page: Page) => page.getByRole("button", { name: "Open player menu" });
const panel = (page: Page) => page.getByRole("menu", { name: "Open player menu" });

test("the player menu opens, closes, and reports its state", async ({ page }) => {
  await openLobby(page);

  await expect(trigger(page)).toHaveAttribute("aria-expanded", "false");
  await expect(panel(page)).toHaveCount(0);

  await trigger(page).click();
  await expect(panel(page)).toBeVisible();
  await expect(trigger(page)).toHaveAttribute("aria-expanded", "true");

  await trigger(page).click();
  await expect(panel(page)).toHaveCount(0);
  await expect(trigger(page)).toHaveAttribute("aria-expanded", "false");
});

test("Escape closes the menu and puts focus back on the trigger", async ({ page }) => {
  await openLobby(page);
  await trigger(page).click();
  await expect(panel(page)).toBeVisible();

  await page.keyboard.press("Escape");
  await expect(panel(page)).toHaveCount(0);

  const focusedLabel = await page.evaluate(() =>
    document.activeElement?.getAttribute("aria-label"),
  );
  expect(focusedLabel).toBe("Open player menu");
});

test("clicking outside closes the menu", async ({ page }) => {
  await openLobby(page);
  await trigger(page).click();
  await expect(panel(page)).toBeVisible();

  await page.locator(".hub-head h1").click();
  await expect(panel(page)).toHaveCount(0);
});

test("arrow keys move through the items and wrap", async ({ page }) => {
  await openLobby(page);
  await trigger(page).focus();
  await page.keyboard.press("ArrowDown");
  await expect(panel(page)).toBeVisible();

  const items = panel(page).getByRole("menuitem");
  await expect(items.first()).toBeFocused();

  await page.keyboard.press("ArrowDown");
  await expect(items.nth(1)).toBeFocused();

  await page.keyboard.press("ArrowUp");
  await page.keyboard.press("ArrowUp");
  await expect(items.last()).toBeFocused();
});

test("choosing an item runs it and closes the menu", async ({ page }) => {
  await openLobby(page);
  await trigger(page).click();
  await panel(page).getByRole("menuitem", { name: "Edit profile" }).click();

  await expect(panel(page)).toHaveCount(0);
  await expect(page.getByRole("dialog", { name: /edit player details/i })).toBeVisible();
});

const NARROW = { width: 640, height: 844 };

test.describe("narrow viewport", () => {
  test.use({ viewport: NARROW });

  test("the panel stays inside a narrow viewport", async ({ page }) => {
    await enterLobby(page);
    await trigger(page).click();
    await expect(panel(page)).toBeVisible();

    const box = (await panel(page).boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(NARROW.width);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  });
});
