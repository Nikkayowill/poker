import { admitGuest, openSave } from "./farm";
import { expect, test } from "./fixtures";

test.use({ viewport: { width: 932, height: 430 }, screenshot: "off" });

test("Friends fits a narrow phone and can be read from the keyboard", async ({ context, page }) => {
  await admitGuest(context);
  await openSave(page);
  await page.setViewportSize({ width: 568, height: 320 });
  await page.getByRole("button", { name: "More" }).click();
  const menu = page.getByRole("dialog", { name: "Farm menu" });
  await menu.getByRole("tab", { name: "Items" }).click();
  await page.keyboard.press("ArrowDown");
  const people = menu.getByRole("tab", { name: "Friends" });
  await expect(people).toBeFocused();
  const panel = menu.getByRole("tabpanel", { name: "Friends" });
  await expect(panel).toBeVisible();

  // Exercise the actual grid with an unbroken name, without changing the roster.
  const name = panel.locator(".sa-people-name").first();
  await name.evaluate((el) => { el.textContent = "W".repeat(48); });
  expect(await panel.evaluate((el) => el.scrollWidth - el.clientWidth)).toBe(0);
  expect(await name.evaluate((el) => el.getBoundingClientRect().right <= el.nextElementSibling!.getBoundingClientRect().left)).toBe(true);
  await page.keyboard.press("Tab");
  await expect(panel).toBeFocused();
  await page.keyboard.press("End");
  await expect(panel.getByText(/^Still to meet/)).toBeInViewport();
  await page.keyboard.press("Shift+Tab");
  await expect(people).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(menu).toHaveCount(0);
});
