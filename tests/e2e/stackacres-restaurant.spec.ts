import type { Bake, Recipe } from "@/lib/stackacres/bakery";
import { STACKACRES_DAY_MS, STACKACRES_HOUR_MS, gameHourAt } from "@/lib/stackacres/clock";
import { RESTAURANT_ROOM, restaurantPlan, type RestaurantPlacement } from "@/lib/stackacres/restaurant-layout";
import { expect, test, type BrowserContext, type Page } from "./fixtures";
import { doorOf, enterFarm, takeKitchenJob, tapShopkeeper, grantAccess, standAt as place, tapSettledWorld as tap, unlockAdmin } from "./farm";

test.use({ hasTouch: true, viewport: { width: 932, height: 430 } });

interface Scene {
  clientPointFor: (x: number, y: number) => { x: number; y: number };
  areaName: string;
}
interface Ticket {
  id: string;
  step: string;
  seat: string;
  by: string | null;
  scores: Record<string, number>;
  bake?: Bake;
}
interface Farm {
  clock: { serverNowMs: number; offsetMs: number };
  bakery: Farm["restaurant"];
  restaurant: { owned: boolean; state: { layout: RestaurantPlacement[]; shift: { tickets: Ticket[]; recipes?: Recipe[] } } | null };
}

const RESTAURANT_DOOR = doorOf("city", "restaurant");
const KITCHEN = { x: 440, y: 90 };
const PREP = { x: 432, y: 42 };
const STOVE = { x: 472, y: 40 };
const COUNTER = { x: 432, y: 136 };

const areaName = (page: Page) => page.evaluate(() => (window as unknown as { __stackacres: { scene: Scene } }).__stackacres.scene.areaName);
const read = async (context: BrowserContext) => (await (await context.request.get("/api/stackacres")).json()) as Farm;
const tickets = async (context: BrowserContext) => (await read(context)).restaurant.state?.shift.tickets ?? [];
async function act(context: BrowserContext, data: Record<string, unknown>) {
  const response = await context.request.post("/api/stackacres/actions", { data });
  expect(response.ok(), `${String(data.action)}: ${response.status()} ${await response.text()}`).toBe(true);
}

async function openFarm(page: Page) {
  await enterFarm(page);
}

async function prepareFarm(context: BrowserContext, page: Page) {
  const { profile } = (await (await context.request.post("/api/profile")).json()) as { profile: { id: string } };
  await unlockAdmin(context.request);
  await grantAccess(context.request, profile.id);
  expect((await context.request.post("/api/profile/onboarding")).ok()).toBe(true);
  expect((await context.request.post("/api/admin/gold/adjust", { data: { profileId: profile.id, delta: 100_000 } })).ok()).toBe(true);
  await page.addInitScript(() => {
    HTMLMediaElement.prototype.play = () => Promise.resolve();
    window.localStorage.setItem("sa-ray-welcomed", "1");
  });
  await act(context, { action: "begin-day" });
}

test("a visitor can decline work, then buy through Marlowe without starting an order", async ({ context, page }) => {
  await prepareFarm(context, page);
  await openFarm(page);
  await place(page, "city", { x: RESTAURANT_DOOR.x, y: RESTAURANT_DOOR.y + 64 });
  await tap(page, RESTAURANT_DOOR);
  await expect.poll(() => areaName(page)).toBe("restaurant");
  const manager = page.getByRole("dialog", { name: "Restaurant manager" });
  const sale = page.getByRole("dialog", { name: "The restaurant is for sale" });
  await tap(page, { x: 328, y: 313 });
  await expect(manager).toHaveCount(0);
  await expect(sale).toHaveCount(0);
  expect((await read(context)).restaurant.state).toBeNull();
  await tapShopkeeper(page, "marlowe");
  await manager.getByRole("button", { name: "Are you hiring?" }).click();
  await expect(manager.getByRole("button", { name: "Accept the job" })).toBeVisible();
  await manager.getByRole("button", { name: "I'll look around" }).click();
  expect(await tickets(context)).toEqual([]);
  await expect(page.getByText("Paid shift", { exact: true })).toHaveCount(0);
  await tapShopkeeper(page, "marlowe");
  await manager.getByRole("button", { name: "Ask about buying" }).click();
  await sale.getByRole("button", { name: /^Swipe to buy for/ }).press("Enter");
  await expect(sale).toHaveCount(0);
  expect((await read(context)).restaurant.owned).toBe(true);
  expect(await tickets(context)).toEqual([]);
});

test("buy the restaurant, furnish it, and serve a hand-cooked lunch order", async ({ context, page }) => {
  test.setTimeout(180_000);
  await prepareFarm(context, page);
  const admin = (await context.cookies()).concat(await context.cookies(`${new URL(test.info().project.use.baseURL!).origin}/api/admin`));
  await context.addCookies(admin.filter((cookie) => cookie.path === "/api/admin").map((cookie) => ({ ...cookie, path: "/api/dev" })));
  test.skip(!(await context.request.get("/api/dev/chrono-delorean")).ok(), "Start the server with CHRONO_DELOREAN_MODE=1 to move its clock");
  await openFarm(page);
  await place(page, "city", { x: 1272, y: 624 });
  await page.waitForTimeout(800);
  await tap(page, { x: 1272, y: 560 });
  const sale = page.getByRole("dialog", { name: "The restaurant is for sale" });
  await expect.poll(() => areaName(page)).toBe("restaurant");
  await expect(sale).toHaveCount(0);
  await tapShopkeeper(page, "marlowe");
  await page.getByRole("button", { name: "Ask about buying" }).click();
  await expect(sale).toContainText("60,000");
  await sale.getByRole("button", { name: /^Swipe to buy for/ }).press("Enter");
  await expect(sale).toHaveCount(0);
  expect((await read(context)).restaurant.owned).toBe(true);
  await tapShopkeeper(page, "marlowe");
  await expect.poll(() => areaName(page), { timeout: 15_000 }).toBe("restaurant");
  await expect(page.getByRole("dialog", { name: "Restaurant manager" }).getByRole("button", { name: "Stock the fridge" })).toBeVisible();

  await place(page, "restaurant", KITCHEN);
  await page.getByRole("dialog", { name: "Restaurant manager" }).getByRole("button", { name: "I'll look around" }).click();
  await page.getByRole("button", { name: "Arrange", exact: true }).click();
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await page.getByRole("tab", { name: "Decor" }).click();
  await page.locator(".sa-build-item", { hasText: "Flower Vases" }).getByRole("button", { name: "Buy" }).click();
  await page.getByRole("button", { name: "Put it here" }).click();
  await expect.poll(async () => (await read(context)).restaurant.state?.layout.some((item) => item.kind === "flowers")).toBe(true);
  await page.getByRole("button", { name: "Done" }).click();

  for (const item of ["lettuce", "spinach", "radish", "cabbage", "carrot"]) await act(context, { action: "restaurant-stock", item, quantity: 20, from: "market" });
  const { clock } = await read(context);
  const ahead = (10.9 - gameHourAt(clock.serverNowMs, clock.offsetMs)) * STACKACRES_HOUR_MS;
  const deltaMs = Math.round(ahead <= 0 ? ahead + STACKACRES_DAY_MS : ahead);
  expect((await context.request.post("/api/dev/chrono-delorean", { data: { op: "advance", deltaMs } })).ok()).toBe(true);
  await openFarm(page);
  await place(page, "restaurant", { x: 300, y: 286 });
  await tapShopkeeper(page, "marlowe");
  const manager = page.getByRole("dialog", { name: "Restaurant manager" });
  await expect(manager).toContainText("Marlowe, manager");
  await manager.getByRole("button", { name: "I’ll cover the kitchen" }).click();
  await expect(manager).toContainText("You are on the floor");
  await manager.getByRole("button", { name: "I'll get to work" }).click();
  await place(page, "restaurant", KITCHEN);
  await expect.poll(async () => (await tickets(context)).length, { timeout: 45_000 }).toBeGreaterThan(0);
  const [{ id }] = await tickets(context);
  const mine = async () => (await tickets(context)).find((ticket) => ticket.id === id);
  await expect(page.getByRole("list", { name: "Orders" })).toBeVisible();
  const pin = page.getByRole("button", { name: /^Prioritize/ }).first();
  await pin.tap();
  await expect(pin).toHaveAttribute("aria-pressed", "true");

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
  // The first round of a kind waits for the cook to read it, and a press before it starts does nothing.
  await expect(async () => {
    await page.keyboard.press("Space");
    await expect(page.locator(".sa-chef-knife")).toHaveCSS("animation-name", "sa-cleave", { timeout: 300 });
  }).toPass({ timeout: 10_000 });
  for (let i = 0; i < 3; i++) {
    await page.waitForTimeout(500);
    await page.keyboard.press("Space");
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

for (const viewport of [{ width: 812, height: 375 }, { width: 1280, height: 720 }]) {
test(`work the bakery before buying it and keep its till separate (${viewport.width}px)`, async ({ context, page }) => {
  await page.setViewportSize(viewport);
  await prepareFarm(context, page);
  await openFarm(page);
  await place(page, "city", { x: 1728, y: 680 });
  await tap(page, { x: 1728, y: 624 });
  const board = page.getByRole("dialog", { name: "The bakery is for sale" });
  await expect.poll(() => areaName(page)).toBe("restaurant");
  await expect(board).toHaveCount(0);
  expect((await read(context)).bakery.state).toBeNull();
  await takeKitchenJob(page);
  await expect(page.getByText("Paid shift", { exact: true })).toBeVisible();
  await expect(page.getByText(/Use the prep board/)).toBeVisible();
  await expect.poll(() => areaName(page)).toBe("restaurant");
  await expect(page.getByRole("button", { name: "Arrange", exact: true })).toHaveCount(0);
  await place(page, "restaurant", { x: 200, y: 72 });
  const round = page.getByRole("dialog", { name: /^(Mix|Bake|Decorate): / });
  await tap(page, { x: 192, y: 42 });
  const pick = async () => {
    const line = await round.locator('[aria-current="step"] span').innerText();
    await round.getByRole("button", { name: line.split(" ")[0], exact: true }).tap();
    return line;
  };
  const ingredients = round.getByRole("group", { name: "Recipe ingredients" });
  await expect(ingredients.getByRole("button").last()).toBeInViewport({ ratio: .98 });
  await expect(round.getByRole("button", { name: "Mix this batch" })).toBeInViewport({ ratio: .98 });
  const instruction = await round.getByText("Build the recipe, one scoop at a time.").boundingBox();
  const pantry = await ingredients.boundingBox();
  const status = await round.getByRole("status").boundingBox();
  const bench = await ingredients.evaluate(el => {
    const { y, height } = el.parentElement!.getBoundingClientRect();
    return { y, height };
  });
  const mixButton = await round.getByRole("button", { name: "Mix this batch" }).boundingBox();
  expect(instruction!.y).toBeGreaterThanOrEqual(bench.y);
  expect(mixButton!.y + mixButton!.height).toBeLessThanOrEqual(bench.y + bench.height);
  expect(pantry!.y).toBeGreaterThanOrEqual(instruction!.y + instruction!.height - 1);
  expect(status!.y).toBeGreaterThanOrEqual(pantry!.y + pantry!.height - 1);
  await page.screenshot({ path: test.info().outputPath("recipe-bench.png") });
  await expect(round.getByRole("button", { name: "Mix this batch" })).toBeDisabled();
  await ingredients.getByRole("button", { name: "Egg +1", exact: true }).tap();
  await expect(round.getByRole("button", { name: "Mix this batch" })).toBeDisabled();
  await round.getByRole("button", { name: "Undo ingredient" }).tap();
  await ingredients.getByRole("button", { name: "Flour +1", exact: true }).tap();
  await expect(round.getByText("Recipe matched! Ready for your flavour.")).toBeVisible();
  await round.getByRole("button", { name: "Mix this batch" }).tap();
  const mix = await pick();
  const pour = round.getByRole("button", { name: "Hold to pour" });
  await expect(pour).toBeInViewport({ ratio: 0.98 });
  await pour.focus();
  await page.keyboard.down("Space");
  await page.waitForTimeout(Number(mix.match(/(\d+)%/)![1]) * 36);
  await page.keyboard.up("Space");
  await page.screenshot({ path: test.info().outputPath("dough-work.png") });
  if (viewport.width < 1000) {
    const board = round.getByRole("img", { name: /^Roll the loaf:/ });
    const trail = await board.evaluate(el => {
      const matrix = (el as SVGSVGElement).getScreenCTM()!;
      return [60, 90, 120].flatMap(y => [85, 215].map(x => {
        const point = new DOMPoint(x, y).matrixTransform(matrix);
        return { x: point.x, y: point.y };
      }));
    });
    await page.mouse.move(trail[0].x, trail[0].y);
    await page.mouse.down();
    for (const point of trail.slice(1)) await page.mouse.move(point.x, point.y, { steps: 12 });
    await page.mouse.up();
  } else {
    const workMark = round.getByRole("button", { name: "Work next mark" });
    for (let i = 0; i < 6; i++) await workMark.press("Enter");
  }
  await round.getByRole("button", { name: "Dough ready · finish mixing" }).tap();
  await round.getByRole("button", { name: "Go to oven" }).tap();
  await round.getByRole("button", { name: "Start oven" }).tap();
  await page.waitForTimeout(3000);
  await round.getByRole("button", { name: "Turn tray" }).tap();
  await page.waitForTimeout(3600);
  await round.getByRole("button", { name: "Take out" }).tap();
  await round.getByRole("button", { name: "Decorate" }).tap();
  await pick();
  const spots = round.getByRole("button", { name: /^Spot/ });
  await expect(spots).toHaveCount(3);
  await spots.first().tap();
  await round.getByRole("button", { name: "Undo topping" }).tap();
  await expect(spots).toHaveCount(3);
  for (let i = 0; i < 3; i++) await spots.first().tap();
  await round.getByRole("button", { name: "Add a personal touch" }).tap();
  await round.getByRole("combobox", { name: "Glaze colour" }).selectOption("2");
  await round.getByRole("group", { name: /^Personal decorating canvas/ }).focus();
  for (let i = 0; i < 6; i++) await page.keyboard.press("ArrowUp");
  await page.keyboard.press("Enter");
  await expect(round.getByRole("button", { name: /Personal touches · 1\/8/ })).toBeVisible();
  await page.screenshot({ path: test.info().outputPath("personal-pastry.png") });
  await round.getByRole("button", { name: /Box it/ }).tap();
  await round.getByRole("button", { name: /Take to/ }).tap();
  await expect(page.getByText(/Carrying .* marked pickup spot/)).toBeVisible();
  const { bakery, restaurant } = await read(context);
  expect(restaurant.state).toBeNull();
  expect(bakery.owned).toBe(false);
  const state = bakery.state!;
  expect(state.shift.tickets[0].bake?.dough).toHaveLength(6);
  expect(state.shift.tickets[0].bake?.extras).toHaveLength(1);
  expect(state.shift.tickets[0].bake?.glaze).toBe(2);
  expect(state.shift.recipes?.[0]).toMatchObject({ bakes: 1 });
  const { serveFrom } = restaurantPlan(state.layout, "bakery").seats.find((seat) => seat.id === state.shift.tickets[0].seat)!;
  const destination = { x: (serveFrom.tx + 0.5) * RESTAURANT_ROOM.tile, y: (serveFrom.ty + 0.5) * RESTAURANT_ROOM.tile };
  const marker = await page.evaluate(({ x, y }) => (window as unknown as { __stackacres: { scene: Scene } }).__stackacres.scene.clientPointFor(x, y), destination);
  const orders = await page.locator(".sa-restaurant-strip").boundingBox();
  expect(orders!.x + orders!.width).toBeLessThan(marker.x);
  await tap(page, destination);
  const receipt = page.getByRole("dialog", { name: /^Order served:/ });
  await expect(receipt).toContainText("35 Gold");
  await expect(receipt).toContainText("1/2 recipes");
  await expect(receipt.getByRole("button", { name: "Take order 2/6" })).toBeInViewport({ ratio: .98 });
  await expect(receipt.getByRole("button", { name: /Collect .*Gold/ })).toBeInViewport({ ratio: .98 });
  await receipt.getByRole("button", { name: "Back to bakery" }).tap();
  await tapShopkeeper(page, "marlowe");
  await page.getByRole("button", { name: "Wages and sale" }).click();
  await expect(board).toContainText("Recipe book · 1/15");
  await board.getByRole("button", { name: /Collect .*Gold/ }).click();
  await board.getByRole("button", { name: /^Swipe to buy for/ }).press("Enter");
  await expect(board).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Arrange", exact: true })).toBeVisible();
  expect((await read(context)).bakery.owned).toBe(true);
});

}

test("paid restaurant service chains stations, finishes a plate and earns a guest review", async ({ context, page }) => {
  await page.setViewportSize({ width: 812, height: 375 });
  await prepareFarm(context, page);
  await openFarm(page);
  await place(page, "city", { x: RESTAURANT_DOOR.x, y: RESTAURANT_DOOR.y + 64 });
  await tap(page, RESTAURANT_DOOR);
  await expect.poll(() => areaName(page), { timeout: 15_000 }).toBe("restaurant");
  await expect(page.getByRole("dialog", { name: /Restaurant manager|for sale/ })).toHaveCount(0);
  expect((await read(context)).restaurant.state).toBeNull();
  await takeKitchenJob(page);
  await place(page, "restaurant", KITCHEN);
  await tap(page, PREP);
  const chop = page.getByRole("button", { name: "Chop", exact: true });
  await expect(chop).toBeInViewport({ ratio: .95 });
  await page.waitForTimeout(3200);
  await chop.tap();
  await page.getByRole("button", { name: "Go to stove" }).tap();
  const mix = page.getByRole("button", { name: "Mix", exact: true });
  await expect(mix).toBeInViewport({ ratio: .95 });
  await mix.tap();
  await page.getByRole("button", { name: "Plate the dish" }).tap({ timeout: 15_000 });
  for (const part of ["Base", "Main", "Side", "Garnish"]) await page.locator(".sa-cook-part", { hasText: part }).tap();
  const finish = page.getByRole("button", { name: "Dress now" });
  await expect(finish).toBeInViewport({ ratio: .95 });
  await finish.tap();
  await page.getByRole("button", { name: "Pick up order" }).tap();
  await expect(page.getByText(/Carrying .* marked seat/)).toBeVisible();
  const state = (await read(context)).restaurant.state!;
  const { serveFrom } = restaurantPlan(state.layout).seats.find(s => s.id === state.shift.tickets[0].seat)!;
  const tile = RESTAURANT_ROOM.tile;
  await tap(page, { x: (serveFrom.tx + 0.5) * tile, y: (serveFrom.ty + 0.5) * tile });
  const review = page.getByRole("dialog", { name: "Guest review" });
  await expect(review).toContainText("Gold");
  await page.setViewportSize({ width: 1280, height: 720 });
  const next = review.getByRole("button", { name: /^Next/ });
  await expect(next).toBeInViewport({ ratio: .95 });
  await next.click();
  await expect(review).toHaveCount(0);
  await expect(page.getByText(/Use the prep board/)).toBeVisible();
});
