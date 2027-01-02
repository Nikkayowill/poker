import { fishLengthLabel } from "@/lib/stackacres/fishing";
import { FISH_MARKER_SPAN, type FishingGaugeState } from "@/lib/stackacres/fishing-gauge";
import { newBook } from "@/lib/stackacres/fishing-trips";
import { admitGuest, enterFarm, openSave, standAt, worldPoint } from "./farm";
import { expect, test, type Locator, type Page } from "./fixtures";

test.use({ viewport: { width: 667, height: 375 }, isMobile: true, hasTouch: true });

test.afterEach(async ({ page }) => {
  // Returning to the tab can start a farm refresh just before teardown.
  await page.unrouteAll({ behavior: "wait" });
});

function setServerDay(clock: { offsetMs: number; serverNowMs: number }, day: number) {
  const noon = (day + 0.5) * 86_400_000;
  clock.offsetMs += clock.serverNowMs - noon;
  clock.serverNowMs = noon;
}

async function openFishLog(page: Page) {
  await page.getByRole("button", { name: "More", exact: true }).tap();
  const menu = page.getByRole("dialog", { name: "Farm menu" });
  await menu.getByRole("tab", { name: "Items", exact: true }).tap();
  await menu.getByRole("button", { name: "Fish", exact: true }).tap();
  await menu.getByRole("button", { name: "Fish Log" }).tap();
  return menu.getByRole("region", { name: "Fish Log", exact: true });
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
      setServerDay(data.clock, day);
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
  await expect(unfilled).toContainText("City bank or pier");
  await expect(unfilled).toContainText(/rod if the net/i);
  await expect(unfilled).not.toContainText(fishLengthLabel(lifetime));
  await expect(log.getByRole("listitem").filter({ hasText: "Mackerel" })).toHaveCount(0);
  await expect(log).toContainText("your booth");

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
  await page.screenshot({ path: test.info().outputPath("phone-log.png") });
  const menu = page.getByRole("dialog", { name: "Farm menu" });
  await menu.getByRole("button", { name: "Close", exact: true }).tap();
  await expect(menu).toBeHidden();

  // Use the open Homestead bank whose water stays clear of the phone HUD.
  await standAt(page, "homestead", { x: 808, y: 760 });
  const water = await worldPoint(page, { x: 808, y: 744 });
  await page.touchscreen.tap(water.x, water.y);
  const aim = page.getByRole("region", { name: "Fishing", exact: true });
  await aim.getByRole("button", { name: "Fishing kit" }).tap();
  await aim.getByRole("button", { name: "Trips & records" }).tap();
  const trips = page.getByRole("dialog", { name: "Fishing trips" });
  await checkSavedBest(trips);
  await page.screenshot({ path: test.info().outputPath("phone-trips.png") });
  await expect(trips.getByRole("button", { name: "Start derby" })).toBeEnabled();
  await trips.getByRole("button", { name: "Back to cast" }).tap();
  await expect(aim.getByRole("button", { name: "Hold to cast" })).toBeVisible();
  await aim.getByRole("button", { name: "Back", exact: true }).tap();
  await expect(aim).toBeHidden();

  // Resume with the log still open on the next UTC day.
  const reopened = await openFishLog(page);
  await checkSavedBest(reopened);
  day++;
  await page.clock.setFixedTime(new Date(Date.now() + 86_400_000));
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  const next = await targetIn(reopened);
  await expect(next).toContainText("Herring");
  await expect(next).toContainText("Not caught today");
  await expect(next).not.toContainText(fishLengthLabel(daily.bestMm));

  // The next inland target should also change the casting advice in the open log.
  day++;
  await page.clock.setFixedTime(new Date(Date.now() + 2 * 86_400_000));
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await expect(next).toContainText("Yellow Perch");
  await expect(next).toContainText("inland bank or the Homestead dock");
  await expect(next).not.toContainText("City bank");
});

test("a derby net landing uses the confirmed fish and settlement day, then recasts", async ({ context, page }) => {
  await admitGuest(context);
  // Exercise a real fight and both local requests. Fix the displayed bite and
  // the confirmed catch to different species and advance UTC on settlement.
  let day = daily.day - 1;
  await page.route("/api/stackacres/bite", async (route) => {
    const response = await route.fetch();
    expect(response.ok()).toBe(true);
    await route.fulfill({ response, json: { ...await response.json(), bite: { species: "perch", length: 190 } } });
  });
  await page.route(/\/api\/stackacres(?:\/actions)?$/, async (route) => {
    const response = await route.fetch();
    const data = await response.json();
    if (data.fishCaught) {
      day = daily.day;
      data.fishCaught = { species: daily.species, length: daily.bestMm, news: "new" };
      data.fishLog = { bluegill: { caught: 1, best: daily.bestMm } };
    }
    if (data.clock) setServerDay(data.clock, day);
    await route.fulfill({ response, json: data });
  });
  await openSave(page);
  await standAt(page, "homestead", { x: 808, y: 760 });
  const water = await worldPoint(page, { x: 808, y: 744 });
  await page.touchscreen.tap(water.x, water.y);
  const aim = page.getByRole("region", { name: "Fishing", exact: true });
  await aim.getByRole("button", { name: "Fishing kit" }).tap();
  await aim.getByRole("button", { name: "Cast net" }).tap();
  await aim.getByRole("button", { name: "Trips & records" }).tap();
  const trips = page.getByRole("dialog", { name: "Fishing trips" });
  await expect(await targetIn(trips)).toContainText("Mackerel");
  await trips.getByRole("button", { name: "Start derby" }).tap();
  const saved = page.waitForResponse((r) => r.url().endsWith("/api/stackacres/fishing-book")
    && r.request().method() === "POST" && !!r.request().postDataJSON().book.daily);
  await aim.getByRole("button", { name: "Hold to cast" }).tap();
  // The gauge exposes its state and ordinary hold/release controls to tests.
  await page.waitForFunction((span) => {
    type Gauge = { peek(): FishingGaugeState; hold(): void; release(): void };
    const { game } = (window as unknown as {
      __stackacres: { game: { scene: { getScene(key: string): Gauge | null } } };
    }).__stackacres;
    const gauge = game.scene.getScene("stackacres-fishing");
    const state = gauge?.peek();
    if (!gauge || !state?.net) return false;
    if (state.phase !== "playing") return true;
    const centre = state.fishPos + span / 2;
    if (state.net.heldMs >= 120 && state.barPos + state.barSpan >= centre) gauge.release();
    else gauge.hold();
    return false;
  }, FISH_MARKER_SPAN, { timeout: 30_000 });
  const card = page.getByRole("region", { name: "Catch", exact: true });
  await expect(card).toContainText("Daily target met");
  await expect(card).toContainText("Bluegill");
  await expect(card).toContainText("On the fish");
  await expect(card).toContainText("your booth");
  await expect(card).toContainText("Cast 2/3");
  await expect(card.getByRole("button")).toHaveCount(2);
  await page.screenshot({ path: test.info().outputPath("phone-landing.png") });
  await card.getByRole("button", { name: "Cast again" }).tap();
  await expect(aim).toBeVisible();
  expect((await (await saved).json()).book).toMatchObject({
    daily, memories: { bluegill: { bank: "shore", gear: "net" } },
    derby: { rounds: [{ species: "bluegill" }] },
  });
});
