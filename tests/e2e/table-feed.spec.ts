import { expect, test } from "./fixtures";

for (const viewport of [
  { name: "desktop", width: 1440, height: 900, minFontPx: 12 },
  { name: "portrait phone", width: 390, height: 844, minFontPx: 11 },
  // The short-viewport breakpoint used to drop the feed entirely. With the
  // seat pills gone that left a landscape phone with nowhere at all to read
  // what just happened, so it is back as a corner overlay and has to stay.
  { name: "landscape phone", width: 844, height: 390, minFontPx: 10 },
]) {
  test(`the table feed is readable and clear of every seat on ${viewport.name}`, async ({ browser }) => {
    const context = await browser.newContext({
      viewport: { width: viewport.width, height: viewport.height },
    });
    try {
      await context.request.post("/api/profile");
      const response = await context.request.post("/api/games", {
        data: { name: "Feed QA", isPrivate: true, tier: "1k", buyIn: 1000 },
      });
      expect(response.ok()).toBe(true);
      const payload = await response.json();
      const page = await context.newPage();
      await page.goto(`/?table=${payload.game.id}`);
      await page.getByRole("button", { name: "Play as guest" }).click();
      await expect(page.locator(".poker-table-wrap")).toBeVisible();

      const feed = page.locator(".table-feed");
      await expect(feed).toBeVisible();
      await expect(feed).toContainText("blinds");

      const measured = await page.evaluate(() => {
        const element = document.querySelector(".table-feed");
        if (!element) return null;
        const box = element.getBoundingClientRect();
        const seats = [...document.querySelectorAll(".player-seat")]
          .map((seat) => seat.getBoundingClientRect());
        return {
          fontPx: Number.parseFloat(getComputedStyle(element).fontSize),
          width: box.width,
          height: box.height,
          collidingSeats: seats.filter((seat) =>
            box.left < seat.right && box.right > seat.left
            && box.top < seat.bottom && box.bottom > seat.top).length,
          insideViewport: box.left >= 0 && box.right <= window.innerWidth
            && box.top >= 0 && box.bottom <= window.innerHeight,
        };
      });

      expect(measured).not.toBeNull();
      expect(measured!.collidingSeats).toBe(0);
      expect(measured!.insideViewport).toBe(true);
      expect(measured!.fontPx).toBeGreaterThanOrEqual(viewport.minFontPx);
      expect(measured!.width).toBeGreaterThan(60);
      expect(measured!.height).toBeGreaterThan(12);
    } finally {
      await context.close();
    }
  });
}

test("no seat prints a status pill under itself any more", async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  try {
    await context.request.post("/api/profile");
    const response = await context.request.post("/api/games", {
      data: { name: "Pill QA", isPrivate: true, tier: "1k", buyIn: 1000 },
    });
    expect(response.ok()).toBe(true);
    const payload = await response.json();
    const page = await context.newPage();
    await page.goto(`/?table=${payload.game.id}`);
    await page.getByRole("button", { name: "Play as guest" }).click();
    await expect(page.locator(".poker-table-wrap")).toBeVisible();

    await expect(page.locator(".status-pill")).toHaveCount(0);
    await expect(page.locator(".action-pill")).toHaveCount(0);
  } finally {
    await context.close();
  }
});

for (const viewport of [
  { name: "desktop", width: 1440, height: 900 },
  { name: "portrait phone", width: 390, height: 844 },
  { name: "landscape phone", width: 844, height: 390 },
]) {
  test(`the feed clears an eight-max 10:30 seat on ${viewport.name}`, async ({ browser }) => {
    const context = await browser.newContext({
      viewport: { width: viewport.width, height: viewport.height },
    });
    try {
      await context.request.post("/api/profile");
      const response = await context.request.post("/api/games", {
        data: { name: "Feed 8max QA", isPrivate: true, tier: "1k", buyIn: 1000 },
      });
      expect(response.ok()).toBe(true);
      const payload = await response.json();
      const page = await context.newPage();
      await page.goto(`/?table=${payload.game.id}`);
      await page.getByRole("button", { name: "Play as guest" }).click();
      await expect(page.locator(".poker-table-wrap")).toBeVisible();
      await expect(page.locator(".table-feed")).toContainText("blinds");

      const clearance = await page.evaluate(() => {
        const list = document.querySelector(".table-feed")!;
        list.innerHTML = "";
        for (let index = 0; index < 3; index += 1) {
          const item = document.createElement("li");
          item.textContent = "Bartholomew raises to 250,000 and Constantine calls it down";
          list.appendChild(item);
        }

        const feed = list.getBoundingClientRect();
        const wrap = document.querySelector(".poker-table-wrap")!.getBoundingClientRect();

        const portrait = wrap.height > wrap.width;
        const rx = portrait ? 37 : wrap.width <= 620 ? 38 : 46;
        const ry = portrait ? 44 : 36;
        const centreX = wrap.left + ((50 - rx * Math.SQRT1_2) / 100) * wrap.width;
        const centreY = wrap.top + ((50 - ry * Math.SQRT1_2) / 100) * wrap.height;
        const base = Math.min(wrap.width * 0.26, wrap.height * 0.3);
        const size = Math.round(base * (Math.sin(Math.PI / 8) / Math.sin(Math.PI / 6)));
        const seat = {
          left: centreX - size / 2,
          right: centreX + size / 2,
          top: centreY - size / 2,
          bottom: centreY + size / 2,
        };

        const overlaps = feed.left < seat.right && feed.right > seat.left
          && feed.top < seat.bottom && feed.bottom > seat.top;
        return { overlaps, verticalGap: seat.top - feed.bottom };
      });

      expect(clearance.overlaps).toBe(false);
      expect(clearance.verticalGap).toBeGreaterThan(16);
    } finally {
      await context.close();
    }
  });
}
