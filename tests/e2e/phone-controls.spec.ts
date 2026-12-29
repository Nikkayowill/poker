import { expect, test } from "./fixtures";
import type { Browser, Page } from "@playwright/test";

const PHONES = [
  { width: 667, height: 375 },
  { width: 740, height: 360 },
  { width: 844, height: 390 },
  { width: 932, height: 430 },
];

async function sitDown(browser: Browser, broke = false): Promise<Page> {
  const context = await browser.newContext({ viewport: PHONES[2], hasTouch: true });
  await context.request.post("/api/profile");
  const response = await context.request.post("/api/games", {
    data: { name: "Phone QA", isPrivate: true, tier: "1k", buyIn: 1000 },
  });
  expect(response.ok()).toBe(true);
  const { game } = await response.json();
  const page = await context.newPage();
  if (broke) {
    // The table must hold still, or the real hand's next update replaces the broke one.
    await page.route(/\/advance$/, (route) => route.fulfill({ status: 204 }));
    await page.route(new RegExp(`/api/games/${game.id}(\\?|$)`), async (route) => {
      const answer = await route.fetch();
      const body = await answer.json();
      Object.assign(body.game, { status: "complete", street: "showdown", legalActions: null, nextHandAt: null });
      for (const seat of body.game.seats) if (seat.isMine) seat.stack = 0;
      await route.fulfill({ response: answer, json: body });
    });
  }
  await page.goto(`/?table=${game.id}`);
  await page.getByRole("button", { name: "Play as guest" }).click();
  await expect(page.locator(".scene-lit")).toBeVisible();
  return page;
}

const edge = (page: Page, selector: string, side: "left" | "right") =>
  page.locator(selector).evaluateAll((elements, wanted) => {
    const edges = elements.map((element) => element.getBoundingClientRect()[wanted]);
    return wanted === "left" ? Math.min(...edges) : Math.max(...edges);
  }, side);

test("the betting buttons and the raise drawer stay off the player's cards on a phone", async ({ browser }) => {
  const page = await sitDown(browser);
  try {
    const raise = page.locator(".action-button-raise");
    await expect(page.locator(".action-bar-your-turn")).toBeVisible({ timeout: 60_000 });
    await expect(raise).toBeEnabled();
    const cards = ".own-cards .dealt-card-shell";
    for (const size of PHONES) {
      await page.setViewportSize(size);
      await expect.poll(async () =>
        (await edge(page, ".action-slot-controls button", "left")) - (await edge(page, cards, "right")),
      { message: `buttons at ${size.width}` }).toBeGreaterThanOrEqual(0);
    }
    await raise.click();
    for (const size of PHONES) {
      await page.setViewportSize(size);
      await expect.poll(async () =>
        (await edge(page, ".raise-drawer", "left")) - (await edge(page, cards, "right")),
      { message: `drawer at ${size.width}` }).toBeGreaterThanOrEqual(0);
    }
    await page.locator(".raise-drawer-cancel").click();
    await expect(page.locator(".raise-drawer")).toHaveCount(0);
  } finally {
    await page.context().close();
  }
});

test("Rebuy is whole and on screen when a phone player goes broke", async ({ browser }) => {
  const page = await sitDown(browser, true);
  try {
    const rebuy = page.getByRole("button", { name: "Rebuy" });
    for (const size of PHONES) {
      await page.setViewportSize(size);
      await expect(rebuy).toBeInViewport({ ratio: 1 });
      expect(await rebuy.evaluate((button) => button.scrollWidth <= Math.ceil(button.getBoundingClientRect().width))).toBe(true);
    }
  } finally {
    await page.context().close();
  }
});
