import { expect, test, type Browser, type Page } from "./fixtures";

const TABLE = { name: "Racetrack QA", isPrivate: true, tier: "1k", buyIn: 1000 };
const PORTRAIT = { width: 390, height: 844 };
const LANDSCAPE = { width: 844, height: 390 };

const RACETRACK_CLASS = "scene-room-racetrack";

async function seatAtRacetrack(browser: Browser, size: { width: number; height: number }) {
  const context = await browser.newContext({ viewport: size });
  await context.request.post("/api/profile");
  const created = await context.request.post("/api/games", { data: TABLE });
  expect(created.ok()).toBe(true);
  const gameId = (await created.json()).game.id as string;
  const page = await context.newPage();
  await page.goto(`/?table=${gameId}`);
  await expect(page.locator(".poker-table-wrap")).toBeVisible({ timeout: 60_000 });
  await page.waitForFunction(() => Boolean(window.__stackchipsScene), null, { timeout: 60_000 });
  return { context, page };
}

const roomClass = (page: Page) =>
  page.evaluate(() => document.querySelector(".table-area")?.className ?? "");

test("the 2.5D table returns after the portrait mobile fallback", async ({ browser }) => {
  test.setTimeout(120_000);
  const { context, page } = await seatAtRacetrack(browser, PORTRAIT);
  try {
    await expect(page.getByRole("status")).toContainText("Turn your phone sideways");
    await expect.poll(() => roomClass(page), { timeout: 20_000 }).not.toContain(RACETRACK_CLASS);

    await page.setViewportSize(LANDSCAPE);
    await expect.poll(() => roomClass(page), { timeout: 20_000 }).toContain(RACETRACK_CLASS);

    await page.setViewportSize(PORTRAIT);
    await expect(page.getByRole("status")).toContainText("Turn your phone sideways");
    await expect.poll(() => roomClass(page), { timeout: 20_000 }).not.toContain(RACETRACK_CLASS);
  } finally {
    await context.close();
  }
});
