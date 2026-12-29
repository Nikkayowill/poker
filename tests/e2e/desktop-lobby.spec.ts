import { expect, test } from "./fixtures";
import { ARCADE_GAMES } from "../../lib/arcade/games";

test("the desktop lobby links every open game, and Escape closes the buy-in", async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto("/");
  await page.locator('input[type="checkbox"]').first().click({ force: true });
  await page.getByRole("button", { name: "Play as guest" }).click();

  const panel = page.locator(".hub-tile-arcade");
  await expect(panel).toBeVisible();
  const hrefs = await panel.locator("a").evaluateAll((links) => links.map((link) => link.getAttribute("href")));
  const open = ARCADE_GAMES.filter((game) => game.status === "live" && game.href).map((game) => game.href);
  expect([...hrefs].sort()).toEqual([...open].sort());

  await page.locator(".hub-tile-play").click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
});
