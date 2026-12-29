import { expect, test } from "./fixtures";

test("a table link shows the table as soon as a guest is in", async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  try {
    await context.request.post("/api/profile");
    const response = await context.request.post("/api/games", {
      data: { name: "Link QA", isPrivate: true, tier: "1k", buyIn: 1000 },
    });
    expect(response.ok()).toBe(true);
    const { game } = await response.json();
    const page = await context.newPage();
    await page.goto(`/?table=${game.id}`);
    await page.getByRole("button", { name: "Play as guest" }).click();
    await expect(page.locator(".scene-lit")).toBeVisible();
    // The loader's own fallback is six seconds, which is most of a turn.
    await expect(page.locator('canvas[data-phase="idle"]')).toBeAttached({ timeout: 3_000 });
  } finally {
    await context.close();
  }
});
