import { expect, test, type Page, type BrowserContext } from "./fixtures";
import { admitGuest, grassRun, openSave, standAt, tapWorld } from "./farm";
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
