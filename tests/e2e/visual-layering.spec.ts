import { randomUUID } from "node:crypto";
import { expect, test, type Browser, type Page } from "./fixtures";

type ViewportCase = {
  name: string;
  width: number;
  height: number;
  screenshot?: string;
};

const viewports: ViewportCase[] = [
  {
    name: "reference desktop",
    width: 1144,
    height: 846,
    screenshot: "artifacts/screenshots/table-layering-after-1144x846.png",
  },
  { name: "desktop", width: 1440, height: 900 },
  { name: "tablet", width: 1024, height: 768 },
  { name: "mobile landscape", width: 844, height: 390 },
  { name: "mobile portrait", width: 390, height: 844 },
];

function overlaps(
  a: { x: number; y: number; width: number; height: number },
  b: { x: number; y: number; width: number; height: number },
) {
  return a.x < b.x + b.width
    && a.x + a.width > b.x
    && a.y < b.y + b.height
    && a.y + a.height > b.y;
}

async function openIsolatedTable(browser: Browser, viewport: ViewportCase, baseURL: string) {
  const context = await browser.newContext({
    viewport: { width: viewport.width, height: viewport.height },
  });
  await context.addCookies([
    { name: "river_session", value: randomUUID(), url: baseURL },
  ]);
  const response = await context.request.post("/api/games", {
    data: { name: "Visual QA", isPrivate: true, tier: "1k", buyIn: 1000 },
  });
  expect(response.ok(), `POST /api/games ${response.status()}: ${await response.text()}`)
    .toBe(true);
  const payload = await response.json();
  const page = await context.newPage();
  await page.goto(`/?table=${payload.game.id}`);
  await expect(page.locator(".account-entry-page")).toBeVisible();
  await page.getByRole("button", { name: "Play as guest" }).click();
  await expect(page.locator(".poker-table-wrap")).toBeVisible();
  return { context, page };
}

async function verifyLocalLayout(page: Page) {
  const local = page.locator(".seat-mine");
  const avatar = local.locator(".seat-figure");
  const cards = local.locator(".own-cards");
  const plate = local.locator(".seat-plate");

  await expect(avatar).toBeVisible();
  await expect(cards).toBeVisible();
  await expect(plate).toBeVisible();
  await expect(local.locator(".seat-turn-status")).toHaveCount(0);

  await page.locator(".seat-mine .dealt-card-shell").first().evaluate((shell) =>
    Promise.all(shell.getAnimations().map((animation) => animation.finished.catch(() => undefined))),
  );

  const boxes = await page.evaluate(() => {
    const read = (selector: string, root: ParentNode = document) => {
      const element = root.querySelector(selector);
      if (!element) return null;
      const rect = element.getBoundingClientRect();
      if (rect.width === 0 && rect.height === 0) return null;
      return { x: rect.x, y: rect.y, width: rect.width, height: rect.height };
    };
    const seat = document.querySelector(".seat-mine");
    return {
      avatarBox: seat ? read(".seat-figure", seat) : null,
      cardsBox: seat ? read(".own-cards", seat) : null,
      plateBox: seat ? read(".seat-plate", seat) : null,
      actionBox: read(".action-bar"),
      neighbourPlates: [...document.querySelectorAll(".player-seat:not(.seat-mine)")]
        .map((other) => {
          const plate = other.querySelector(".seat-plate");
          if (!plate) return null;
          const rect = plate.getBoundingClientRect();
          const name = other.querySelector(".seat-name-row strong");
          return {
            name: name?.textContent ?? "?",
            x: rect.x, y: rect.y, width: rect.width, height: rect.height,
          };
        })
        .filter((entry): entry is NonNullable<typeof entry> => entry !== null),
    };
  });
  const { avatarBox, cardsBox, plateBox, actionBox, neighbourPlates } = boxes;
  expect(avatarBox).not.toBeNull();
  expect(cardsBox).not.toBeNull();
  expect(plateBox).not.toBeNull();
  expect(actionBox).not.toBeNull();
  expect(neighbourPlates.length).toBeGreaterThan(0);

  expect(overlaps(avatarBox!, cardsBox!)).toBe(false);
  for (const neighbour of neighbourPlates) {
    const overlapX = Math.min(cardsBox!.x + cardsBox!.width, neighbour.x + neighbour.width)
      - Math.max(cardsBox!.x, neighbour.x);
    const overlapY = Math.min(cardsBox!.y + cardsBox!.height, neighbour.y + neighbour.height)
      - Math.max(cardsBox!.y, neighbour.y);
    expect({ seat: neighbour.name, covered: overlapX > 1 && overlapY > 1 })
      .toEqual({ seat: neighbour.name, covered: false });
  }
  expect(plateBox!.y + plateBox!.height).toBeLessThanOrEqual(actionBox!.y);
}

async function verifyOpponentLayout(page: Page) {
  const seats = page.locator(".seat-ring:not(.seat-mine)");
  const count = await seats.count();
  for (let index = 0; index < count; index += 1) {
    const seat = seats.nth(index);
    const figure = seat.locator(".seat-figure");
    const cards = seat.locator(".seat-cards");
    const figureBox = await figure.boundingBox();
    const cardsBox = await cards.boundingBox();
    expect(figureBox).not.toBeNull();
    expect(figureBox!.y).toBeGreaterThanOrEqual(0);
    if (cardsBox) {
      expect(cardsBox.y + cardsBox.height).toBeLessThanOrEqual(figureBox!.y + figureBox!.height * 0.3);
    }
  }
}

test("@visual table layers keep cards, portraits, status and controls in reserved space", async ({ browser, baseURL }) => {
  for (const viewport of viewports) {
    const { context, page } = await openIsolatedTable(browser, viewport, baseURL!);
    try {
      await test.step(viewport.name, async () => {
        await verifyLocalLayout(page);
        await verifyOpponentLayout(page);
        const rearRailContent = await page.locator(".poker-table-wrap").evaluate((element) =>
          getComputedStyle(element, "::before").content,
        );
        expect(rearRailContent).toBe("none");
        if (viewport.screenshot) {
          await page.screenshot({ path: viewport.screenshot, fullPage: true });
        }
      });
    } finally {
      await context.close();
    }
  }
});
