import { STACKACRES_DAY_MS, STACKACRES_HOUR_MS, gameHourAt } from "@/lib/stackacres/clock";
import { RESTAURANT_ROOM, restaurantPlan, type RestaurantPlacement } from "@/lib/stackacres/restaurant-layout";
import { expect, test, type BrowserContext, type Page } from "./fixtures";

/**
 * The restaurant in the City (lib/stackacres/restaurant.ts): bought at its door, furnished between shifts, and
 * an order cooked by hand through all three rounds. Needs CHRONO_DELOREAN_MODE=1 on the server to bring lunch round.
 */

test.use({ hasTouch: true, viewport: { width: 932, height: 430 } });

interface Scene {
  placeFarmer: (area: string, at: { x: number; y: number }) => Promise<void>;
  clientPointFor: (x: number, y: number) => { x: number; y: number };
  areaName: string;
}
interface Ticket {
  id: string;
  step: string;
  seat: string;
  by: string | null;
  scores: Record<string, number>;
}
interface Farm {
  clock: { serverNowMs: number; offsetMs: number };
  bakery: Farm["restaurant"];
  restaurant: { owned: boolean; state: { layout: RestaurantPlacement[]; shift: { tickets: Ticket[] } } | null };
}

/** Where to tap in the room: the starting prep board, stove and counter, and where to stand near them. */
const KITCHEN = { x: 330, y: 90 };
const PREP = { x: 328, y: 42 };
const STOVE = { x: 280, y: 40 };
const COUNTER = { x: 288, y: 104 };

const place = (page: Page, area: string, at: { x: number; y: number }) =>
  page.evaluate(([where, spot]) => (window as unknown as { __stackacres: { scene: Scene } }).__stackacres.scene.placeFarmer(where, spot), [area, at] as const);
const areaName = (page: Page) => page.evaluate(() => (window as unknown as { __stackacres: { scene: Scene } }).__stackacres.scene.areaName);
async function tap(page: Page, at: { x: number; y: number }) {
  const point = await page.evaluate(([x, y]) => (window as unknown as { __stackacres: { scene: Scene } }).__stackacres.scene.clientPointFor(x, y), [at.x, at.y] as const);
  await page.mouse.click(point.x, point.y);
}
const read = async (context: BrowserContext) => (await (await context.request.get("/api/stackacres")).json()) as Farm;
const tickets = async (context: BrowserContext) => (await read(context)).restaurant.state?.shift.tickets ?? [];
async function act(context: BrowserContext, data: Record<string, unknown>) {
  const response = await context.request.post("/api/stackacres/actions", { data });
  expect(response.ok(), `${String(data.action)}: ${response.status()} ${await response.text()}`).toBe(true);
}

async function openFarm(page: Page) {
  await page.goto("/games/stackacres");
  await page.getByRole("button", { name: "Play", exact: true }).click({ timeout: 30_000 });
  await page.getByRole("button", { name: "Open farm save 1" }).click({ timeout: 30_000 });
  await page.waitForFunction(() => "__stackacres" in window, null, { timeout: 60_000 });
}

async function prepareFarm(context: BrowserContext, page: Page) {
  const { profile } = (await (await context.request.post("/api/profile")).json()) as { profile: { id: string } };
  expect((await context.request.post("/api/admin/session", { data: { secret: "playwright-admin-secret" } })).ok()).toBe(true);
  expect((await context.request.post("/api/admin/stackacres-access", { data: { profileId: profile.id, allowed: true } })).ok()).toBe(true);
  expect((await context.request.post("/api/profile/onboarding")).ok()).toBe(true);
  expect((await context.request.post("/api/admin/gold/adjust", { data: { profileId: profile.id, delta: 100_000 } })).ok()).toBe(true);
  await page.addInitScript(() => {
    HTMLMediaElement.prototype.play = () => Promise.resolve();
    window.localStorage.setItem("sa-ray-welcomed", "1");
  });
  await act(context, { action: "begin-day" });
}

test("buy the restaurant, furnish it, and serve a hand-cooked lunch order", async ({ context, page }) => {
  test.setTimeout(180_000);
  await prepareFarm(context, page);
  const admin = (await context.cookies()).concat(await context.cookies(`${new URL(test.info().project.use.baseURL!).origin}/api/admin`));
  await context.addCookies(admin.filter((cookie) => cookie.path === "/api/admin").map((cookie) => ({ ...cookie, path: "/api/dev" })));
  test.skip(!(await context.request.get("/api/dev/chrono-delorean")).ok(), "Start the server with CHRONO_DELOREAN_MODE=1 to move its clock");
  // The door is shut until it's bought.
  await openFarm(page);
  await place(page, "city", { x: 786, y: 640 });
  await page.waitForTimeout(800);
  await tap(page, { x: 786, y: 540 });
  const sale = page.getByRole("dialog", { name: "The restaurant is for sale" });
  await expect(sale).toContainText("60,000");
  await sale.getByRole("button", { name: "Buy it" }).click();
  await expect(sale).toHaveCount(0);
  expect((await read(context)).restaurant.owned).toBe(true);
  await tap(page, { x: 786, y: 560 });
  await expect.poll(() => areaName(page), { timeout: 15_000 }).toBe("restaurant");

  // Decor goes down between shifts.
  await place(page, "restaurant", KITCHEN);
  await page.getByRole("button", { name: "Arrange", exact: true }).click();
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await page.getByRole("tab", { name: "Decor" }).click();
  await page.locator(".sa-build-item", { hasText: "Flower Vases" }).getByRole("button", { name: "Buy" }).click();
  await page.getByRole("button", { name: "Put it here" }).click();
  await expect.poll(async () => (await read(context)).restaurant.state?.layout.some((item) => item.kind === "flowers")).toBe(true);
  await page.getByRole("button", { name: "Done" }).click();

  // Lunch, with food in the fridge and nobody hired: the owner cooks.
  for (const item of ["lettuce", "spinach", "radish", "cabbage", "carrot"]) await act(context, { action: "restaurant-stock", item, quantity: 20, from: "market" });
  const { clock } = await read(context);
  const ahead = (10.9 - gameHourAt(clock.serverNowMs, clock.offsetMs)) * STACKACRES_HOUR_MS;
  const deltaMs = Math.round(ahead <= 0 ? ahead + STACKACRES_DAY_MS : ahead);
  expect((await context.request.post("/api/dev/chrono-delorean", { data: { op: "advance", deltaMs } })).ok()).toBe(true);
  await openFarm(page);
  await place(page, "restaurant", KITCHEN);
  await expect.poll(async () => (await tickets(context)).length, { timeout: 45_000 }).toBeGreaterThan(0);
  const [{ id }] = await tickets(context);
  const mine = async () => (await tickets(context)).find((ticket) => ticket.id === id);
  await expect(page.getByRole("list", { name: "Orders" })).toBeVisible();

  // Walking away from a round puts the ticket straight back in the queue.
  const round = page.getByRole("dialog", { name: /^(Chop|Cook|Plate): / });
  await tap(page, PREP);
  await expect(page.getByRole("button", { name: "Chop", exact: true })).toBeVisible();
  await expect(page.locator(".sa-chef-knife").first()).toBeInViewport();
  await page.keyboard.press("Escape");
  await expect(round).toHaveCount(0);
  await expect.poll(async () => (await mine())?.by).toBeNull();
  expect((await mine())?.step).toBe("prep");

  // Space plays the round. It used to land on the close button.
  await tap(page, PREP);
  await expect(page.getByRole("button", { name: "Chop", exact: true })).toBeFocused();
  await page.waitForTimeout(1_000);
  for (let i = 0; i < 4; i++) {
    await page.keyboard.press("Space");
    if (i === 0) await expect(page.locator(".sa-chef-knife")).toHaveCSS("animation-name", "sa-cleave");
    await page.waitForTimeout(500);
  }
  await expect.poll(async () => (await mine())?.step, { timeout: 15_000 }).toBe("cook");
  await expect(round).toHaveCount(0);

  await tap(page, STOVE);
  const dishArt = page.locator(".sa-kitchen-vessel .sa-dish-art");
  await expect(dishArt).toBeInViewport({ ratio: 0.98 });
  await expect.poll(() => dishArt.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBe(128);
  await expect(dishArt).toHaveCSS("image-rendering", "pixelated");
  await expect(page.getByRole("button", { name: /^(Heat|Mix)$/ })).toBeVisible();
  await expect.poll(async () => (await mine())?.step, { timeout: 15_000 }).toBe("plate");
  await expect(round).toHaveCount(0);

  await tap(page, COUNTER);
  for (const part of ["Base", "Main", "Side", "Garnish"]) await page.locator(".sa-cook-part", { hasText: part }).click();
  await expect(round).toHaveCount(0);
  await expect(page.getByText("Pick up the order at the pass-through counter.")).toBeVisible();
  await tap(page, COUNTER);
  await expect(page.getByText(/Carrying .* marked seat/)).toBeVisible();
  const state = (await read(context)).restaurant.state!;
  const ticket = state.shift.tickets.find((order) => order.id === id)!;
  expect(ticket.by).toBe("you");
  const { serveFrom } = restaurantPlan(state.layout).seats.find((seat) => seat.id === ticket.seat)!;
  const tile = RESTAURANT_ROOM.tile;
  await tap(page, { x: (serveFrom.tx + 0.5) * tile, y: (serveFrom.ty + 0.5) * tile });
  await expect(page.getByText("Order served.", { exact: true })).toBeVisible();
  await expect.poll(async () => (await mine())?.step).toBe("eat");
});


test("work the bakery before buying it and keep its till separate", async ({ context, page }) => {
  await page.setViewportSize({ width: 812, height: 375 });
  await prepareFarm(context, page);
  await openFarm(page);
  await place(page, "city", { x: 682, y: 440 });
  await tap(page, { x: 682, y: 372 });
  const board = page.getByRole("dialog", { name: "The bakery is for sale" });
  await board.getByRole("button", { name: "Work a shift" }).click();
  await expect(page.getByText("Paid shift", { exact: true })).toBeVisible();
  await expect(page.getByText(/Use the prep board/)).toBeVisible();
  await expect.poll(() => areaName(page)).toBe("restaurant");
  await expect(page.getByRole("button", { name: "Arrange", exact: true })).toHaveCount(0);
  await place(page, "restaurant", KITCHEN);
  const round = page.getByRole("dialog", { name: /^(Fold|Cook|Plate): / });
  await tap(page, PREP);
  await expect(page.getByRole("button", { name: "Fold left" })).toBeInViewport({ ratio: 0.98 });
  await expect(page.locator(".sa-chef-hand").first()).toBeInViewport();
  await expect(page.locator(".sa-cook-lane-marks > span").first()).toHaveCSS("color", "rgb(50, 23, 40)");
  const [left, right] = await page.locator(".sa-chef-hand").evaluateAll((hands) => hands.map((hand) => hand.getBoundingClientRect().x));
  expect(right).toBeGreaterThan(left);
  await page.waitForTimeout(1_400);
  await page.getByRole("button", { name: "Fold left" }).tap();
  await expect(page.locator(".sa-dough")).toHaveCSS("animation-name", "sa-dough-press");
  await expect(round).toHaveCount(0);
  await tap(page, STOVE);
  const dishArt = page.locator(".sa-kitchen-vessel .sa-dish-art");
  await expect(dishArt).toBeInViewport({ ratio: 0.98 });
  await expect.poll(() => dishArt.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBe(128);
  await expect(dishArt).toHaveCSS("image-rendering", "pixelated");
  await expect(page.getByRole("button", { name: /Rotate tray/ })).toBeInViewport({ ratio: 0.98 });
  await page.waitForTimeout(2_700);
  await page.getByRole("button", { name: /Rotate tray/ }).tap();
  await expect(page.locator(".sa-kitchen-vessel")).toHaveCSS("animation-name", "sa-tray-slide");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect(page.locator(".sa-kitchen-vessel")).toHaveCSS("animation-name", "none");
  await expect(page.locator(".sa-oven-embers")).toBeHidden();
  await expect(round).toHaveCount(0, { timeout: 15_000 });
  await tap(page, COUNTER);
  for (const part of ["Base", "Main", "Side", "Garnish"]) await page.locator(".sa-cook-part", { hasText: part }).click();
  await expect(round).toHaveCount(0);
  await expect(page.getByText(/Pick up the order/)).toBeVisible();
  await tap(page, COUNTER);
  await expect(page.getByText(/Carrying .* marked seat/)).toBeVisible();
  const { bakery, restaurant } = await read(context);
  expect(restaurant.state).toBeNull();
  expect(bakery.owned).toBe(false);
  const state = bakery.state!;
  const { serveFrom } = restaurantPlan(state.layout).seats.find((seat) => seat.id === state.shift.tickets[0].seat)!;
  const destination = { x: (serveFrom.tx + 0.5) * RESTAURANT_ROOM.tile, y: (serveFrom.ty + 0.5) * RESTAURANT_ROOM.tile };
  const marker = await page.evaluate(({ x, y }) => (window as unknown as { __stackacres: { scene: Scene } }).__stackacres.scene.clientPointFor(x, y), destination);
  const orders = await page.locator(".sa-restaurant-strip").boundingBox();
  expect(orders!.x + orders!.width).toBeLessThan(marker.x);
  await tap(page, destination);
  await page.getByRole("button", { name: /Collect .*Gold/ }).click();
  await board.getByRole("button", { name: /Collect .*Gold/ }).click();
  await board.getByRole("button", { name: "Buy it" }).click();
  await expect(board).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Arrange", exact: true })).toBeVisible();
  expect((await read(context)).bakery.owned).toBe(true);
});
