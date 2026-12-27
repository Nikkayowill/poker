import { expect, test, type Browser } from "./fixtures";

async function seatAtTable(browser: Browser, viewport: { width: number; height: number }) {
  const context = await browser.newContext({ viewport });
  await context.request.post("/api/profile");
  const response = await context.request.post("/api/games", {
    data: { name: "Deal QA", isPrivate: true, tier: "1k", buyIn: 1000 },
  });
  expect(response.ok()).toBe(true);
  const payload = await response.json();
  const page = await context.newPage();
  await page.goto(`/?table=${payload.game.id}`);
  await page.getByRole("button", { name: "Play as guest" }).click();
  await expect(page.locator(".poker-table-wrap")).toBeVisible();
  await waitForOwnHoleCards(page);
  return { context, page };
}

async function waitForOwnHoleCards(page: import("@playwright/test").Page) {
  await expect(page.locator(".own-cards .dealt-card-shell")).toHaveCount(2, { timeout: 90_000 });
  await expect(page.locator(".seat-cards").first()).toBeVisible();
}

test("every hole card is dealt from the deck on the felt", async ({ browser }) => {
  test.setTimeout(180_000);
  const { context, page } = await seatAtTable(browser, { width: 1440, height: 900 });
  try {
    const seats = await page.evaluate(() => {
      const anchor = document.querySelector(".pot-anchor")?.getBoundingClientRect();
      if (!anchor) return null;
      const deck = { x: anchor.left + anchor.width / 2, y: anchor.top + anchor.height / 2 };
      return [...document.querySelectorAll<HTMLElement>(".player-seat")].map((seat) => {
        const cards = seat.querySelector<HTMLElement>(".seat-cards");
        const style = cards ? getComputedStyle(cards) : null;
        const rect = seat.getBoundingClientRect();
        return {
          isMine: seat.classList.contains("seat-mine"),
          dealX: Number.parseFloat(style?.getPropertyValue("--deal-x") ?? "NaN"),
          dealY: Number.parseFloat(style?.getPropertyValue("--deal-y") ?? "NaN"),
          centreX: rect.left + rect.width / 2,
          centreY: rect.top + rect.height / 2,
          deckX: deck.x,
          deckY: deck.y,
        };
      });
    });

    expect(seats).not.toBeNull();
    expect(seats!.length).toBe(6);
    // One seat is the local player. They sit on the ring like everyone else
    // now; what still makes them worth naming here is that theirs was the
    // seat that used to animate from nowhere at all.
    expect(seats!.filter((seat) => seat.isMine)).toHaveLength(1);

    const TOLERANCE_PX = 16;
    for (const seat of seats!) {
      expect({
        isMine: seat.isMine,
        dealX: Number.isFinite(seat.dealX),
        dealY: Number.isFinite(seat.dealY),
      }).toEqual({ isMine: seat.isMine, dealX: true, dealY: true });
      expect(Math.abs(seat.centreX + seat.dealX - seat.deckX)).toBeLessThanOrEqual(TOLERANCE_PX);
      expect(Math.abs(seat.centreY + seat.dealY - seat.deckY)).toBeLessThanOrEqual(TOLERANCE_PX);
      expect(Math.hypot(seat.dealX, seat.dealY)).toBeGreaterThan(TOLERANCE_PX * 5);
    }

    const distinctY = new Set(seats!.map((seat) => Math.round(seat.dealY / 10)));
    expect(distinctY.size).toBeGreaterThan(2);
    expect(seats!.some((seat) => seat.dealX > 20)).toBe(true);
    expect(seats!.some((seat) => seat.dealX < -20)).toBe(true);
  } finally {
    await context.close();
  }
});

test("the local player is dealt first, and the whole deal clears quickly", async ({ browser }) => {
  test.setTimeout(180_000);
  const { context, page } = await seatAtTable(browser, { width: 390, height: 844 });
  try {
    const delays = await page.evaluate(() =>
      [...document.querySelectorAll<HTMLElement>(".player-seat")].map((seat) => ({
        isMine: seat.classList.contains("seat-mine"),
        delays: [...seat.querySelectorAll<HTMLElement>(".dealt-card-shell")].map((shell) =>
          Number.parseFloat(getComputedStyle(shell).animationDelay) * 1000,
        ),
      })),
    );

    const mine = delays.find((seat) => seat.isMine);
    expect(mine?.delays.length).toBe(2);
    const everyDelay = delays.flatMap((seat) => seat.delays);
    expect(everyDelay.length).toBeGreaterThan(0);
    expect(Math.min(...mine!.delays)).toBe(Math.min(...everyDelay));
    expect(Math.max(...everyDelay)).toBeLessThan(1_000);
  } finally {
    await context.close();
  }
});

test("community cards transition in rather than snapping", async ({ browser }) => {
  test.setTimeout(180_000);
  const { context, page } = await seatAtTable(browser, { width: 1440, height: 900 });
  try {
    await expect(page.locator(".community-card-shell")).toHaveCount(5);
    const ghostAnimations = await page.locator(".community-card-shell").evaluateAll((shells) =>
      shells.map((shell) => ({
        hasFlipper: Boolean(shell.querySelector(".community-card-flipper")),
        animation: shell.querySelector(".community-card-flipper")
          ? getComputedStyle(shell.querySelector(".community-card-flipper")!).animationName
          : null,
      })),
    );
    for (const slot of ghostAnimations) {
      if (slot.hasFlipper) expect(slot.animation).toBe("community-flip");
    }
  } finally {
    await context.close();
  }
});
