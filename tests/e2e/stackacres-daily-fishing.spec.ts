import { fishLengthLabel } from "@/lib/stackacres/fishing";
import { newBook } from "@/lib/stackacres/fishing-trips";
import { admitGuest, enterFarm, openSave, standAt, worldPoint } from "./farm";
import { expect, test, type Locator, type Page } from "./fixtures";

test.use({ viewport: { width: 667, height: 375 }, isMobile: true, hasTouch: true });

async function openFishLog(page: Page) {
  await page.getByRole("button", { name: "More", exact: true }).tap();
  const menu = page.getByRole("dialog", { name: "Farm menu" });
  await menu.getByRole("tab", { name: "Fish", exact: true }).tap();
  return menu.getByRole("tabpanel", { name: "Fish", exact: true });
}

async function targetIn(panel: Locator) {
  const card = panel.getByRole("region", { name: "Daily fishing target", exact: true });
  await expect(card).toBeVisible();
  await card.scrollIntoViewIfNeeded();
  await expect(card).toBeInViewport({ ratio: 0.98 });
  expect(await card.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
  await expect(card.getByRole("button")).toHaveCount(0);
  return card;
}

const daily = { day: 20_804, species: "bluegill", bestMm: 216 } as const;
const lifetime = 292;

async function checkSavedBest(panel: Locator) {
  const card = await targetIn(panel);
  await expect(card).toContainText("Bluegill");
  await expect(card).toContainText(/lake/i);
  await expect(card).toContainText(/surface/i);
  await expect(card.getByText(/today.s best/i)).toContainText(fishLengthLabel(daily.bestMm));
  await expect(card.getByText(/all-time best/i)).toContainText(fishLengthLabel(lifetime));
}

test("phone Fish Log and Trips show the same saved target after reopening (fixture, no landing)", async ({ context, page }) => {
  await admitGuest(context);
  // Supply a deterministic UTC day and lifetime log in the farm responses. Keep the farm's
  // own day/hour intact and leave the save route, book sync and server clock conversion real.
  let day = daily.day - 1;
  await page.route(/\/api\/stackacres(?:\/actions)?$/, async (route) => {
    const response = await route.fetch();
    const data = await response.json();
    if (data.clock) {
      const noon = (day + 0.5) * 86_400_000;
      data.clock.offsetMs += data.clock.serverNowMs - noon;
      data.clock.serverNowMs = noon;
      data.fishLog = { bluegill: { caught: 3, best: lifetime } };
    }
    await route.fulfill({ response, json: data });
  });

  const path = "/api/stackacres/fishing-book";
  const [opening] = await Promise.all([page.waitForRequest(path), openSave(page)]);
  const save = opening.headers()["x-stackacres-save"];
  expect(save).toMatch(/^1:/);
  const log = await openFishLog(page);
  const unfilled = await targetIn(log);
  await expect(unfilled).toContainText("Mackerel");
  await expect(unfilled).toContainText(/harbour/i);
  await expect(unfilled).toContainText(/midwater/i);
  await expect(unfilled).toContainText(/not caught today/i);
  await expect(unfilled).not.toContainText(fishLengthLabel(lifetime));
  await expect(log.getByRole("listitem").filter({ hasText: "Mackerel" })).toHaveCount(0);
  await expect(log).toContainText("General Store");

  // Simulate another device's book on the next UTC day. No local storage injection.
  day = daily.day;
  const saved = await context.request.post(path, {
    headers: { "X-StackAcres-Save": save },
    data: { book: { ...newBook(), daily } },
  });
  expect(saved.ok()).toBe(true);
  expect((await saved.json()).book.daily).toEqual(daily);
  await enterFarm(page);
  await checkSavedBest(await openFishLog(page));
  const menu = page.getByRole("dialog", { name: "Farm menu" });
  await menu.getByRole("button", { name: "Close", exact: true }).tap();
  await expect(menu).toBeHidden();

  await standAt(page, "homestead", { x: 400, y: 120 });
  const dock = await worldPoint(page, { x: 400, y: 92 });
  await page.touchscreen.tap(dock.x, dock.y);
  const aim = page.getByRole("region", { name: "Fishing", exact: true });
  await aim.getByRole("button", { name: "Fishing kit" }).tap();
  await aim.getByRole("button", { name: "Trips & records" }).tap();
  const trips = page.getByRole("dialog", { name: "Fishing trips" });
  await checkSavedBest(trips);
  await expect(trips.getByRole("button", { name: "Start derby" })).toBeEnabled();
  await trips.getByRole("button", { name: "Back to cast" }).tap();
  await expect(aim.getByRole("button", { name: "Hold to cast" })).toBeVisible();
  await aim.getByRole("button", { name: "Back", exact: true }).tap();
  await expect(aim).toBeHidden();
});
