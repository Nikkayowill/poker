import { expect, test, type Page, type BrowserContext } from "./fixtures";
import { admitGuest, grassRun, openSave, pickSaveOne, standAt, tapCounter, tapSeedStall, tapWorld } from "./farm";
import { STACKACRES_CATALOGUE, STACKACRES_FEED } from "@/lib/stackacres/catalogue";
import { mapToSoilTile } from "@/lib/stackacres/hoeable";
import type { UseSquare } from "@/components/arcade/stackacres/world-contract";

const view = async (context: BrowserContext) => (await (await context.request.get("/api/stackacres")).json());

async function prepare(page: Page, context: BrowserContext) {
  await admitGuest(context);
  expect((await context.request.post("/api/stackacres/actions", { data: { action: "claim-starter-seeds" } })).ok()).toBe(true);
  await openSave(page);
  const [tile] = grassRun(1, { tx: 24, ty: 25 });
  const point = { x: tile.tx * 16 + 8, y: tile.ty * 16 + 8 };
  await standAt(page, "homestead", { x: point.x, y: point.y - 16 });
  await tapWorld(page, point);
  await expect.poll(async () => (await view(context)).soilTiles.length).toBeGreaterThan(0);
  return point;
}

async function sow(page: Page, point: { x: number; y: number }) {
  await tapWorld(page, point);
  const wheel = page.getByRole("group", { name: "Seeds", exact: true });
  if (await wheel.isVisible()) {
    await wheel.getByRole("radio", { name: /Radish/ }).click();
    await tapWorld(page, point);
  }
}

async function leave(page: Page) {
  await page.getByRole("button", { name: "More", exact: true }).click();
  await page.getByRole("button", { name: "Return to home screen", exact: true }).click();
  await page.getByRole("alertdialog", { name: "Leave the farm?" }).getByRole("button", { name: "Go to the home screen" }).click();
}

test("leaving waits for a delayed planting before opening the title and saves it once", async ({ page, context }) => {
  const point = await prepare(page, context);
  let release!: () => void;
  const wait = new Promise<void>((resolve) => { release = resolve; });
  await page.route("**/api/stackacres/actions", async (route) => {
    if (route.request().postDataJSON().action === "stock") await wait;
    await route.continue();
  });
  const sent = page.waitForRequest((request) => request.url().endsWith("/api/stackacres/actions") && request.postDataJSON().action === "stock");
  await sow(page, point);
  await sent;
  await leave(page);
  await expect(page.getByRole("button", { name: "Saving farm…" })).toBeDisabled();
  await expect(page.locator(".sa-play-screen")).toHaveCount(0);
  release();
  await expect(page.getByRole("button", { name: "Play", exact: true })).toBeVisible();
  expect((await view(context)).units.filter((unit: { stock: string }) => unit.stock === "radish")).toHaveLength(1);
  expect((await view(context)).seedStock.radish).toBe(2);
  await page.unrouteAll({ behavior: "wait" });
});

test("a confirmed refusal settles the queue without replanting or spending seeds", async ({ page, context }) => {
  const point = await prepare(page, context);
  let attempts = 0;
  let release!: () => void;
  const wait = new Promise<void>((resolve) => { release = resolve; });
  await page.route("**/api/stackacres/actions", async (route) => {
    if (route.request().postDataJSON().action === "stock") {
      attempts += 1;
      await wait;
      await route.fulfill({ status: 409, json: { error: "The planting could not be saved." } });
    } else await route.continue();
  });
  const sent = page.waitForRequest((request) => request.url().endsWith("/api/stackacres/actions") && request.postDataJSON().action === "stock");
  await sow(page, point);
  await sent;
  await leave(page);
  await expect(page.getByRole("button", { name: "Saving farm…" })).toBeDisabled();
  release();
  await expect(page.getByRole("button", { name: "Play", exact: true })).toBeVisible();
  expect(attempts).toBe(1);
  const farm = await view(context);
  expect(farm.seedStock.radish).toBe(3);
  expect(farm.units.filter((unit: { stock: string }) => unit.stock === "radish")).toHaveLength(0);
  await page.unrouteAll({ behavior: "wait" });
});

test("an unconfirmed planting keeps the farmer on screen after retries", async ({ page, context }) => {
  const point = await prepare(page, context);
  const keys: string[] = [];
  await page.route("**/api/stackacres/actions", async (route) => {
    const body = route.request().postDataJSON();
    if (body.action !== "stock") return route.continue();
    keys.push(body.key);
    await route.abort("failed");
  });
  await sow(page, point);
  await expect(page.getByText("Could not reach the farm. Check your connection.", { exact: true })).toBeVisible();
  const attempts = keys.length;
  await leave(page);
  await expect(page.getByRole("button", { name: "Go to the home screen" })).toBeEnabled();
  await expect(page.getByRole("alertdialog", { name: "Leave the farm?" })).toBeVisible();
  await expect(page.locator(".sa-play-screen")).toHaveCount(0);
  expect(keys.length).toBeGreaterThan(attempts);
  expect(new Set(keys).size).toBe(1);
  expect((await view(context)).seedStock.radish).toBe(3);
  await page.unrouteAll({ behavior: "wait" });
});

test("resuming after lost replies replays the committed planting with the same key", async ({ page, context }) => {
  const point = await prepare(page, context);
  const keys: string[] = [];
  let resumed = false;
  await page.route("**/api/stackacres/actions", async (route) => {
    const body = route.request().postDataJSON();
    if (body.action !== "stock") return route.continue();
    keys.push(body.key);
    if (!resumed) {
      const response = await route.fetch();
      expect(response.ok()).toBe(true);
      await route.abort("failed");
    } else await route.continue();
  });
  await sow(page, point);
  await expect(page.getByText("Could not reach the farm. Check your connection.", { exact: true })).toBeVisible();
  expect(keys).toHaveLength(3);
  expect((await view(context)).seedStock.radish).toBe(2);
  resumed = true;
  await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent("pagehide")));
  await page.evaluate(() => {
    document.dispatchEvent(new Event("visibilitychange"));
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await expect.poll(() => keys.length).toBe(4);
  await expect(page.getByText("Could not reach the farm. Check your connection.", { exact: true })).toBeHidden();
  await expect(page.getByText("Some farm actions could not be confirmed. Check your connection and try again.", { exact: true })).toBeHidden();
  expect(new Set(keys).size).toBe(1);
  expect((await view(context)).seedStock.radish).toBe(2);
  expect((await view(context)).units.filter((unit: { stock: string }) => unit.stock === "radish")).toHaveLength(1);
  await page.unrouteAll({ behavior: "wait" });
});

test("a planting the server is still saving is asked after under the same key before leaving", async ({ page, context }) => {
  const point = await prepare(page, context);
  const before = await view(context);
  const keys: string[] = [];
  let saving = true;
  await page.route("**/api/stackacres/actions", async (route) => {
    const body = route.request().postDataJSON();
    if (body.action !== "stock") return route.continue();
    keys.push(body.key);
    // What the server answers a resend while the first request is still running: the farm from before it.
    if (saving) await route.fulfill({ status: 200, json: { ...before, stillSaving: true } });
    else await route.continue();
  });
  await sow(page, point);
  await expect(page.getByText("Still saving that one. Give it a moment.")).toBeVisible();
  await leave(page);
  await expect.poll(() => keys.length).toBeGreaterThanOrEqual(6);
  await expect(page.locator(".sa-play-screen")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Go to the home screen" })).toBeEnabled();
  saving = false;
  await page.getByRole("button", { name: "Go to the home screen" }).click();
  await expect(page.getByRole("button", { name: "Play", exact: true })).toBeVisible();
  expect(new Set(keys).size).toBe(1);
  expect((await view(context)).units.filter((unit: { stock: string }) => unit.stock === "radish")).toHaveLength(1);
  expect((await view(context)).seedStock.radish).toBe(2);
  await page.unrouteAll({ behavior: "wait" });
});

async function wheatStall(page: Page, context: BrowserContext) {
  await admitGuest(context);
  await openSave(page, { hour: 11 });
  await tapSeedStall(page);
  const sheet = page.getByRole("dialog", { name: "Seed seller" });
  const wheat = sheet.locator(".sa-stock-card", { hasText: "Wheat" });
  const buy = wheat.getByRole("button", { name: /^Buy 1,/ });
  await expect(buy).toBeEnabled();
  const balance = async () => {
    const farm = await view(context);
    return { gold: farm.profile.goldBalance, wheat: farm.seedStock.wheat ?? 0 };
  };
  return { buy, sheet, wheat, balance, before: await balance() };
}

const throttled = { status: 429, headers: { "Retry-After": "1" } };

test("a first-attempt 429 refuses the purchase without queuing a buy on leave", async ({ page, context }) => {
  const { buy, sheet, balance, before } = await wheatStall(page, context);
  let attempts = 0;
  await page.route("**/api/stackacres/actions", async (route) => {
    if (route.request().postDataJSON().action !== "buy-seed") return route.continue();
    attempts++;
    await route.fulfill(throttled);
  });
  await buy.click();
  await expect(page.getByText("Too many taps. Give it 1s.")).toBeVisible();
  await sheet.getByRole("button", { name: "Close" }).click();
  await leave(page);
  await expect(page.getByRole("button", { name: "Play", exact: true })).toBeVisible();
  expect(attempts).toBe(1);
  expect(await balance()).toEqual(before);
});

for (const retry of ["Buy", "leave"] as const) {
  test(`a lost purchase reply followed by 429 charges once on retry via ${retry}`, async ({ page, context }) => {
    const { buy, sheet, balance, before } = await wheatStall(page, context);
    const paid = { gold: before.gold - STACKACRES_CATALOGUE.wheat.seedCost, wheat: before.wheat + 1 };
    const stale = await view(context);
    const keys: string[] = [];
    await page.route("**/api/stackacres/actions", async (route) => {
      const body = route.request().postDataJSON();
      if (body.action !== "buy-seed") return route.continue();
      keys.push(body.key);
      if (keys.length === 1) {
        // Commit the actual purchase in memory, then lose only its reply.
        expect((await route.fetch()).ok()).toBe(true);
        return route.abort("failed");
      }
      if (retry === "Buy" && keys.length === 2) return route.fulfill({ json: { ...stale, stillSaving: true } });
      if (keys.length <= 3) return route.fulfill(throttled);
      await route.continue();
    });
    // Activate the focused button once while the shop opens. A second click could mask a lost request.
    await buy.press("Enter");
    await expect(page.getByText("Too many taps. Give it 1s.")).toBeVisible();
    expect(keys[0]).toBeTruthy();
    expect(keys).toHaveLength(retry === "Buy" ? 3 : 2);
    expect(await balance()).toEqual(paid);
    if (retry === "Buy") {
      await buy.click();
      await expect.poll(() => keys.length).toBe(4);
      await expect(buy).toBeEnabled();
    }
    await sheet.getByRole("button", { name: "Close" }).click();
    await leave(page);
    if (retry === "leave") {
      // The first drain is itself rate limited on its first request.
      await expect(page.getByRole("button", { name: "Go to the home screen" })).toBeEnabled();
      expect(keys).toHaveLength(3);
      await page.getByRole("button", { name: "Go to the home screen" }).click();
    }
    await expect(page.getByRole("button", { name: "Play", exact: true })).toBeVisible();
    expect(keys).toEqual(Array(4).fill(keys[0]));
    expect(await balance()).toEqual(paid);
  });
}

async function feedStore(page: Page, context: BrowserContext) {
  await admitGuest(context);
  await openSave(page);
  const store = page.getByRole("dialog", { name: "General Store" });
  const openFeed = async () => {
    await tapCounter(page, "generalstore", "generalstore-counter");
    await store.getByRole("tab", { name: "Feed" }).click();
  };
  await openFeed();
  const card = store.locator(".sa-stock-card", { hasText: "Feed Sack" });
  const buy = card.getByRole("button", { name: /^Buy 1,/ });
  return { store, card, buy, openFeed, before: await view(context) };
}

test("refusing two sacks keeps the unresolved one-sack purchase for the next Buy", async ({ page, context }) => {
  const { card, buy, before } = await feedStore(page, context);
  const keys: string[] = [];
  await page.route("**/api/stackacres/actions", async (route) => {
    const body = route.request().postDataJSON();
    if (body.action !== "buy-feed") return route.continue();
    keys.push(body.key);
    if (keys.length === 1) {
      expect((await route.fetch()).ok()).toBe(true);
      return route.abort("failed");
    }
    if (body.quantity === 2) return route.fulfill({ status: 429, headers: { "Retry-After": "2" } });
    if (keys.length === 2) return route.fulfill(throttled);
    await route.continue();
  });
  await buy.click();
  await expect(page.getByText("Too many taps. Give it 1s.")).toBeVisible();
  await card.getByRole("button", { name: "Increase quantity" }).click();
  await card.getByRole("button", { name: /^Buy 2,/ }).click();
  await expect(page.getByText("Too many taps. Give it 2s.")).toBeVisible();
  await card.getByRole("button", { name: "Decrease quantity" }).click();
  await buy.click();
  await expect(page.getByText("Feed delivered!", { exact: true })).toBeVisible();
  expect(keys[0]).toBeTruthy();
  expect(keys[2]).not.toBe(keys[0]);
  expect(keys).toEqual([keys[0], keys[0], keys[2], keys[0]]);
  const sack = STACKACRES_FEED.feed_sack;
  expect(await view(context)).toMatchObject({
    feed: before.feed + sack.servings,
    profile: { goldBalance: before.profile.goldBalance - sack.cost },
  });
});

test("leaving drains both unresolved quantities of the same seed under their own keys", async ({ page, context }) => {
  const { sheet, wheat, buy, balance, before } = await wheatStall(page, context);
  const requests: { quantity: number; key: string }[] = [];
  let leaving = false;
  await page.route("**/api/stackacres/actions", async (route) => {
    const { action, quantity, key } = route.request().postDataJSON();
    if (action !== "buy-seed") return route.continue();
    requests.push({ quantity, key });
    if (leaving) return route.continue();
    // Each purchase lands, loses its reply and gets throttled on automatic retry.
    if (route.request().headers()["x-action-attempt"] === "2") {
      return route.fulfill({ status: 429, headers: { "Retry-After": String(quantity) } });
    }
    expect((await route.fetch()).ok()).toBe(true);
    await route.abort("failed");
  });
  await buy.click();
  await expect(page.getByText("Too many taps. Give it 1s.")).toBeVisible();
  await wheat.getByRole("button", { name: "Increase quantity" }).click();
  await wheat.getByRole("button", { name: /^Buy 2,/ }).click();
  await expect(page.getByText("Too many taps. Give it 2s.")).toBeVisible();
  leaving = true;
  await sheet.getByRole("button", { name: "Close" }).click();
  await leave(page);
  await expect(page.getByRole("button", { name: "Play", exact: true })).toBeVisible();
  const [one, , two] = requests;
  expect(one.key).not.toBe(two.key);
  expect(requests).toEqual([one, one, two, two, one, two]);
  expect(await balance()).toEqual({ gold: before.gold - 3 * STACKACRES_CATALOGUE.wheat.seedCost, wheat: before.wheat + 3 });
});

test("a feed purchase confirms once after exhausted retries, a throttled drain and a successful replay", async ({ page, context }) => {
  const { store, buy, openFeed, before } = await feedStore(page, context);
  const sack = STACKACRES_FEED.feed_sack;
  const gold = before.profile.goldBalance - sack.cost;
  const feed = before.feed + sack.servings;
  const wallet = page.locator('[data-tour="sa-gold-balance"] strong');
  const servings = store.locator(".sa-sheet-note strong");
  // Track even short-lived delivery notices during failed attempts.
  const receipts = await page.evaluateHandle(() => {
    const seen: string[] = [];
    new MutationObserver((changes) => {
      for (const change of changes) {
        for (const node of change.addedNodes) {
          if (node instanceof Element && node.matches(".sa-toast") && node.textContent === "Feed delivered!") {
            seen.push(node.textContent);
          }
        }
      }
    }).observe(document.body, { childList: true, subtree: true });
    return seen;
  });
  const keys: string[] = [];
  let release!: () => void;
  const wait = new Promise<void>((resolve) => { release = resolve; });
  await page.route("**/api/stackacres/actions", async (route) => {
    const body = route.request().postDataJSON();
    if (body.action !== "buy-feed") return route.continue();
    keys.push(body.key);
    // Commit once and lose the reply, then exhaust the remaining attempts offline.
    if (keys.length === 1) expect((await route.fetch()).ok()).toBe(true);
    if (keys.length <= 3) return route.abort("failed");
    if (keys.length === 4) return route.fulfill({ json: { ...before, stillSaving: true } });
    if (keys.length === 5) return route.fulfill(throttled);
    await wait;
    await route.continue();
  });
  const resume = () => page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  await buy.click();
  await expect(page.getByText("Could not reach the farm. Check your connection.")).toBeVisible();
  expect(keys).toHaveLength(3);
  await expect(servings).toHaveText(String(feed));
  await expect(wallet).toHaveText(gold.toLocaleString("en-US"));
  await resume();
  await expect(page.getByText("Still saving that one. Give it a moment.")).toBeVisible();
  expect(keys).toHaveLength(5);
  await resume();
  try {
    await expect.poll(() => keys.length).toBe(6);
    await expect(buy).toBeDisabled();
    // A refresh already showed the purchase. A replay must not preview another one.
    expect(await servings.textContent()).toBe(String(feed));
    expect(await wallet.textContent()).toBe(gold.toLocaleString("en-US"));
    expect(await receipts.jsonValue()).toEqual([]);
  } finally {
    release();
  }
  await expect(buy).toBeEnabled();
  await expect(page.getByText("Feed delivered!", { exact: true })).toBeVisible();
  expect(await receipts.jsonValue()).toEqual(["Feed delivered!"]);
  await page.reload();
  await pickSaveOne(page);
  await page.waitForFunction(() => "__stackacres" in window);
  await openFeed();
  await expect(servings).toHaveText(String(feed));
  await expect(wallet).toHaveText(gold.toLocaleString("en-US"));
  await expect(page.getByText("Feed delivered!")).toHaveCount(0);
  expect(keys[0]).toBeTruthy();
  expect(keys).toEqual(Array(6).fill(keys[0]));
  expect(await view(context)).toMatchObject({ feed, profile: { goldBalance: gold } });
});

test("pagehide flushes a sowing stroke before its batching timer can fire", async ({ page, context }) => {
  const point = await prepare(page, context);
  const tile = (await view(context)).soilTiles[0];
  await page.clock.install();
  // A little ahead: the installed clock has already moved past a "now" read out here.
  await page.clock.pauseAt(Date.now() + 1000);
  const sent = page.waitForRequest((request) => request.url().endsWith("/api/stackacres/actions") && request.postDataJSON().action === "stock");
  await page.evaluate(({ tile, point }) => {
    const scene = (window as unknown as { __stackacres: { scene: {
      callbacks: { onUseSquare: (square: UseSquare) => void };
      clientPointFor: (x: number, y: number) => { x: number; y: number };
    } } }).__stackacres.scene;
    scene.callbacks.onUseSquare({ tile, unitId: null, at: scene.clientPointFor(point.x, point.y), stroke: true, picked: true });
    window.dispatchEvent(new PageTransitionEvent("pagehide"));
  }, { tile, point });
  await sent;
  await expect.poll(async () => (await view(context)).seedStock.radish).toBe(2);
  expect((await view(context)).units.filter((unit: { stock: string }) => unit.stock === "radish")).toHaveLength(1);
  await page.clock.resume();
});

test("pagehide keeps a sow behind its unfinished bed", async ({ page, context }) => {
  await prepare(page, context);
  const [tile] = grassRun(1, { tx: 30, ty: 27 });
  const point = { x: tile.tx * 16 + 8, y: tile.ty * 16 + 8 };
  await standAt(page, "homestead", { x: point.x, y: point.y - 16 });
  const allowBed = Promise.withResolvers<void>();
  const planted: { tx: number; ty: number }[] = [];
  await page.route("**/api/stackacres/actions", async (route) => {
    const body = route.request().postDataJSON();
    if (body.action === "place-soil-tile") await allowBed.promise;
    if (body.action === "stock") planted.push({ tx: body.tx, ty: body.ty });
    await route.continue();
  });
  try {
    await Promise.all([
      page.waitForRequest((request) => request.url().endsWith("/api/stackacres/actions") && request.postDataJSON().action === "place-soil-tile"),
      tapWorld(page, point),
    ]);
    await sow(page, point);
    await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent("pagehide")));
    await page.waitForTimeout(350);
    expect(planted).toEqual([]);
  } finally {
    allowBed.resolve();
  }
  const coords = mapToSoilTile(tile.tx, tile.ty);
  await expect.poll(() => planted).toEqual([coords]);
  await expect.poll(async () => (await view(context)).seedStock.radish).toBe(2);
  const farm = await view(context);
  const bed = farm.soilTiles.find((each: typeof coords) => each.tx === coords.tx && each.ty === coords.ty);
  expect(bed).toBeDefined();
  expect(farm.units).toContainEqual(expect.objectContaining({ stock: "radish", soilSlot: bed.order }));
});
