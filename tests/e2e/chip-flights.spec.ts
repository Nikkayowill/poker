import { expect, test } from "./fixtures";

test("the pot lands on the winner it was paid to", async ({ browser }) => {
  test.setTimeout(150_000);
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });

  try {
    await context.request.post("/api/profile");
    const created = await context.request.post("/api/games", {
      data: { name: "Funnel QA", isPrivate: true, tier: "1k", buyIn: 1000 },
    });
    expect(created.ok()).toBe(true);
    const gameId = (await created.json()).game.id as string;

    const page = await context.newPage();
    await page.goto(`/?table=${gameId}`);
    await page.getByRole("button", { name: "Play as guest" }).click();
    await expect(page.locator(".poker-table-wrap")).toBeVisible();
    await page.waitForFunction(() => Boolean(window.__stackchipsScene), null, { timeout: 30_000 });

    const readScene = () => page.evaluate(() => {
      const scene = window.__stackchipsScene;
      if (!scene) return null;
      const seats = [...document.querySelectorAll(".player-seat")];
      return {
        funnelSlots: scene.lastFunnel(),
        centres: seats.map((_, slot) => scene.seat(slot)),
        chips: scene.chips(),
        winning: seats
          .map((seat, slot) => (seat.classList.contains("seat-winner") ? slot : -1))
          .filter((slot) => slot >= 0),
      };
    });

    const fold = page.getByRole("button", { name: /^Fold/ });
    await expect(fold).toBeEnabled({ timeout: 30_000 });
    await fold.click();

    let funnelSlots: number[] = [];
    let domWinnerSlots: number[] = [];
    let closest: number[] = [];
    let started: number[] = [];

    const deadline = Date.now() + 100_000;
    while (Date.now() < deadline) {
      const sample = await readScene();
      if (sample) {
        if (funnelSlots.length === 0 && sample.funnelSlots.length > 0) {
          funnelSlots = [...sample.funnelSlots];
          domWinnerSlots = sample.winning;
          closest = sample.centres.map(() => Infinity);
          const centroid = {
            x: sample.chips.reduce((sum, chip) => sum + chip.x, 0) / sample.chips.length,
            y: sample.chips.reduce((sum, chip) => sum + chip.y, 0) / sample.chips.length,
          };
          started = sample.centres.map((centre) => Math.hypot(centroid.x - centre.x, centroid.y - centre.y));
        }
        if (funnelSlots.length > 0) {
          if (sample.winning.length === 0) break;
          sample.centres.forEach((centre, slot) => {
            for (const chip of sample.chips) {
              const distance = Math.hypot(chip.x - centre.x, chip.y - centre.y);
              if (distance < closest[slot]) closest[slot] = distance;
            }
          });
        }
      }
      await page.waitForTimeout(25);
    }

    expect(funnelSlots.length).toBeGreaterThan(0);

    expect([...funnelSlots].sort()).toEqual([...domWinnerSlots].sort());

    const winnerSlot = funnelSlots[0];
    expect(Number.isFinite(closest[winnerSlot])).toBe(true);
    expect(Number.isFinite(started[winnerSlot])).toBe(true);
    expect(started[winnerSlot]).toBeGreaterThan(0);

    const gained = (slot: number) => (started[slot] > 0
      ? (started[slot] - closest[slot]) / started[slot]
      : 0);
    expect(gained(winnerSlot)).toBeGreaterThan(0);
    const ranked = closest
      .map((_, slot) => ({ slot, gain: gained(slot) }))
      .sort((a, b) => b.gain - a.gain);
    expect(
      ranked.slice(0, funnelSlots.length + 1).map((entry) => entry.slot),
    ).toContain(winnerSlot);
  } finally {
    await context.close();
  }
});

test("the pot anchor stays the fixed point every DOM trajectory is measured from", async ({ browser }) => {
  test.setTimeout(120_000);
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  try {
    await context.request.post("/api/profile");
    const created = await context.request.post("/api/games", {
      data: { name: "Pile QA", isPrivate: true, tier: "1k", buyIn: 1000 },
    });
    expect(created.ok()).toBe(true);
    const gameId = (await created.json()).game.id as string;

    const page = await context.newPage();
    await page.goto(`/?table=${gameId}`);
    await page.getByRole("button", { name: "Play as guest" }).click();
    await expect(page.locator(".poker-table-wrap")).toBeVisible();
    await page.waitForFunction(() => Boolean(window.__stackchipsScene), null, { timeout: 30_000 });

    const reading = async () =>
      page.evaluate(() => {
        const el = document.querySelector(".pot-anchor");
        if (!el) return null;
        const r = el.getBoundingClientRect();
        return {
          w: Math.round(r.width),
          h: Math.round(r.height),
          cx: Math.round(r.x + r.width / 2),
          cy: Math.round(r.y + r.height / 2),
          pile: window.__stackchipsScene?.pileSize() ?? 0,
        };
      });

    const before = await reading();
    expect(before).not.toBeNull();
    expect(before!.w).toBeGreaterThan(0);
    expect(before!.h).toBeGreaterThan(0);

    const deadline = Date.now() + 60_000;
    let biggest = before!;
    while (Date.now() < deadline) {
      const current = await reading();
      if (current && current.pile > biggest.pile) biggest = current;
      if (biggest.pile >= 3) break;
      for (const label of [/^Call/, /^Check/]) {
        const button = page.getByRole("button", { name: label }).first();
        if (await button.isEnabled({ timeout: 300 }).catch(() => false)) {
          await button.click({ timeout: 1_500 }).catch(() => undefined);
          break;
        }
      }
      await page.waitForTimeout(350);
    }

    expect(biggest.pile).toBeGreaterThan(0);
    expect({ w: biggest.w, h: biggest.h }).toEqual({ w: before!.w, h: before!.h });
    expect(Math.abs(biggest.cx - before!.cx)).toBeLessThanOrEqual(1);
    expect(Math.abs(biggest.cy - before!.cy)).toBeLessThanOrEqual(1);
  } finally {
    await context.close();
  }
});
