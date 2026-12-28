import { expect, test } from "./fixtures";

test("every seat deals from its own deck", async ({ browser }) => {
  test.setTimeout(180_000);
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  try {
    await context.request.post("/api/profile");
    const response = await context.request.post("/api/games", {
      data: { name: "Deck QA", isPrivate: true, tier: "1k", buyIn: 1000 },
    });
    expect(response.ok()).toBe(true);
    const payload = await response.json();
    const page = await context.newPage();
    await page.goto(`/?table=${payload.game.id}`);
    await page.getByRole("button", { name: "Play as guest" }).click();
    await expect(page.locator(".poker-table-wrap")).toBeVisible();
    await expect(page.locator(".own-cards .dealt-card-shell")).toHaveCount(2, { timeout: 90_000 });
    await expect(page.locator(".seat-cards").first()).toBeVisible();

    const readSeats = () => page.evaluate(() =>
      [...document.querySelectorAll<HTMLElement>(".player-seat")].map((seat) => ({
        isMine: seat.classList.contains("seat-mine"),
        backs: [...seat.querySelectorAll<HTMLElement>(".card-back")].map((back) => {
          const art = back.querySelector("svg.card-back-art");
          return {
            base: art?.querySelector("rect")?.getAttribute("fill") ?? null,
            marks: art ? art.querySelectorAll("path, circle").length : 0,
          };
        }),
      })),
    );

    // A bot that has folded, or is waiting for the next hand, shows no card backs. Read a moment when at least
    // three hold theirs; if fewer do, fold, because the hand only ends once our turn is over.
    const fold = page.getByRole("button", { name: "Fold" });
    let seats = await readSeats();
    await expect
      .poll(async () => {
        seats = await readSeats();
        const holding = seats.filter((seat) => !seat.isMine && seat.backs.length === 2).length;
        if (holding < 3 && await fold.isEnabled({ timeout: 0 }).catch(() => false)) await fold.click();
        return holding;
      }, { timeout: 90_000, intervals: [250] })
      .toBeGreaterThanOrEqual(3);

    expect(seats).toHaveLength(6);

    const mine = seats.filter((seat) => seat.isMine);
    expect(mine).toHaveLength(1);
    expect(mine[0].backs).toHaveLength(0);

    const opponents = seats.filter((seat) => !seat.isMine && seat.backs.length > 0);
    for (const seat of opponents) {
      expect(seat.backs).toHaveLength(2);
      for (const back of seat.backs) {
        expect(back.base).toMatch(/^#[0-9a-f]{6}$/i);
        expect(back.marks).toBeGreaterThan(0);
      }
      expect(seat.backs[0].base).toBe(seat.backs[1].base);
    }

    const decks = new Set(opponents.map((seat) => seat.backs[0].base));
    expect(decks.size).toBeGreaterThan(1);
  } finally {
    await context.close();
  }
});

test("the board flips on a real deck, not a blank card", async ({ browser }) => {
  test.setTimeout(300_000);
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  try {
    await context.request.post("/api/profile");
    const created = await context.request.post("/api/games", {
      data: { name: "Deck QA Board", isPrivate: true, tier: "1k", buyIn: 1000 },
    });
    expect(created.ok()).toBe(true);
    const gameId = (await created.json()).game.id as string;

    const page = await context.newPage();
    await page.goto(`/?table=${gameId}`);
    await page.getByRole("button", { name: "Play as guest" }).click();
    await expect(page.locator(".poker-table-wrap")).toBeVisible();

    await expect(async () => {
      const check = page.getByRole("button", { name: /^(Check|Call)/ });
      if (await check.isEnabled({ timeout: 1_000 }).catch(() => false)) await check.click();
      await expect(page.locator(".community-card-flipper").first()).toBeVisible({ timeout: 3_000 });
    }).toPass({ timeout: 240_000 });

    const board = await page.locator(".community-card-backface").first().evaluate((element) => {
      const art = element.querySelector("svg.card-back-art");
      return {
        base: art?.querySelector("rect")?.getAttribute("fill") ?? null,
        marks: art ? art.querySelectorAll("path, circle").length : 0,
      };
    });
    expect(board.base).toMatch(/^#[0-9a-f]{6}$/i);
    expect(board.marks).toBeGreaterThan(0);
  } finally {
    await context.close();
  }
});
