import { expect, test, type BrowserContext, type Page } from "./fixtures";
import { admitGuest, doorOf, exitOf, grassRun, openSave, setGold, standAt, tapCounter, tapSettledWorld, unlockAdmin } from "./farm";
import { advance, enableClock, WHEAT_RIPENS_MS } from "./stackacres-api";
import { STACKACRES_DAY_MS } from "@/lib/stackacres/clock";
import { FIRST_DAYS_ITEMS, firstDaysStorageKey } from "@/lib/stackacres/first-days";
import { buildingTiles, doorTile, placementProblemForArea } from "@/lib/stackacres/empire-buildings";
import { isWildMapTile, mapToSoilTile } from "@/lib/stackacres/hoeable";
import { isFenceableMapTile } from "@/lib/stackacres/fences";
import { isHomesteadGrass } from "@/lib/stackacres/homestead-grass";

test.use({ viewport: { width: 844, height: 390 } });

const goal = (page: Page) => page.getByTestId("farm-goal");
const menu = (page: Page) => page.getByRole("dialog", { name: "Farm menu" });
const openGuide = (page: Page) => page.getByRole("button", { name: "More" }).click();
const closeGuide = (page: Page) => menu(page).getByRole("button", { name: "Close", exact: true }).click();
const sign = (page: Page, to: string) => page.locator(`[data-gate-pointer="${to}"]`);
const act = async (context: BrowserContext, data: Record<string, unknown>) => {
  const answer = await context.request.post("/api/stackacres/actions", { data });
  expect(answer.ok(), await answer.text()).toBe(true);
};

/** A farm whose list is ticked as far as `done`, with Ray's seeds in the pouch. */
async function farmAt(context: BrowserContext, page: Page, done: readonly string[], rayRest = false) {
  const id = await admitGuest(context);
  await act(context, { action: "claim-starter-seeds" });
  const { slots } = await (await context.request.get("/api/stackacres/save-slots")).json();
  const save = `1:${slots.find((slot: { slot: number }) => slot.slot === 1).generation}`;
  await page.addInitScript(({ key, value }) => window.localStorage.getItem(key) ?? window.localStorage.setItem(key, value), {
    key: firstDaysStorageKey(id), value: JSON.stringify({ save, hidden: false, done, rayRest }),
  });
  return id;
}

const farm = async (context: BrowserContext) =>
  (await (await context.request.get("/api/stackacres")).json()) as {
    profile: { id: string; goldBalance: number };
    units: { id: string; stock: string }[];
    inventory: Record<string, number>;
  };

const give = async (context: BrowserContext, profileId: string, item: string, delta: number) =>
  expect((await context.request.post("/api/admin/stackacres-items", { data: { profileId, item, delta } })).ok()).toBe(true);

/** The first bare patch south of the house where the Workshop and its door fit. */
function workshopSpot() {
  for (let ty = 25; ty < 60; ty++) for (let tx = 4; tx < 40; tx++) {
    const squares = [...buildingTiles("woodshed", tx, ty), doorTile("woodshed", tx, ty)!];
    if (squares.every((t) => isHomesteadGrass(t.tx, t.ty) && !isWildMapTile(t.tx, t.ty)) && !placementProblemForArea("homestead", "woodshed", tx, ty, [])) return { tx, ty };
  }
  throw new Error("nowhere on the Homestead for a Workshop");
}

const PLANTED = ["letter", "clear", "dig", "plant", "water"] as const;

test("Ray's letter fits on a small phone and closes in one tap", async ({ context, page }) => {
  await page.setViewportSize({ width: 667, height: 375 });
  await farmAt(context, page, []);
  await openSave(page, { hour: 7 });
  const hud = page.getByTestId("ray-hud");
  await expect(hud).toHaveAttribute("data-goal", "letter");
  await expect(hud.getByRole("status")).toContainText("front door");
  await hud.getByRole("button", { name: "Farm guide" }).click();
  await expect(goal(page)).toHaveAttribute("data-goal", "letter");
  await page.getByRole("button", { name: "Read it now" }).click();

  const letter = page.getByTestId("ray-letter");
  await expect(letter).toContainText("little hen");
  await expect(letter).toContainText("radishes");
  for (const [width, height] of [[667, 375], [568, 320], [1280, 720]]) {
    await page.setViewportSize({ width, height });
    await expect.poll(() => letter.locator(".sa-letter-body").evaluate(box => box.scrollHeight - box.clientHeight)).toBe(0);
    await expect(letter.getByRole("button", { name: "Put it away" })).toBeInViewport();
  }
  await letter.getByRole("button", { name: "Put it away" }).click();
  await expect(letter).toHaveCount(0);
  await openGuide(page);
  await expect(goal(page)).toHaveAttribute("data-goal", "clear");
});

test("the sign leads to the first weed and the menu explains the next step", async ({ context, page }) => {
  await farmAt(context, page, ["letter"]);
  await openSave(page, { hour: 7 });
  await expect(page.getByTestId("ray-hud")).toHaveAttribute("data-goal", "clear");
  await sign(page, "garden-weed").click();
  await expect(sign(page, "garden-weed")).toHaveCount(0, { timeout: 15_000 });

  await expect(page.getByTestId("ray-hud").getByRole("status")).toContainText("Hoe");
  await openGuide(page);
  await expect(goal(page)).toHaveAttribute("data-goal", "dig", { timeout: 15_000 });
  await expect(goal(page)).toContainText("Each bed holds one seed");
  await goal(page).getByRole("button", { name: "See what this leads to" }).click();
  await expect(menu(page).getByRole("tab", { name: "Progress" })).toBeFocused();
  await expect(menu(page).getByRole("heading", { name: "Bread" })).toBeVisible();
});

test("Ray walks a desktop farmer through digging, sowing and watering with the bottom row", async ({ context, page }, testInfo) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await farmAt(context, page, ["letter", "clear"]);
  await openSave(page, { hour: 9 });
  const at = await page.evaluate((squares) => {
    const { scene } = (window as unknown as { __stackacres: { scene: { targetAt(p: { x: number; y: number }): { kind: string } } } }).__stackacres;
    const clear = squares.map(({ tx, ty }) => ({ x: tx * 16 + 8, y: ty * 16 + 8 })).find(point => scene.targetAt(point).kind === "field");
    if (!clear) throw new Error("No bare ground in reach.");
    return clear;
  }, grassRun(6));
  await standAt(page, "homestead", { x: at.x, y: at.y - 16 });
  const hud = page.getByTestId("ray-hud");
  const use = async (tool: string) => {
    await page.locator(`.sa-toolbelt [data-tool="${tool}"]`).click();
    await tapSettledWorld(page, at);
  };
  await expect(hud).toHaveAttribute("data-goal", "dig");
  await page.screenshot({ path: testInfo.outputPath("homestead-tools.png") });
  await use("hoe");
  await expect(hud).toHaveAttribute("data-goal", "plant");
  await use("seeds");
  await expect.poll(() => hud.getAttribute("data-goal")).toMatch(/^(water|ray-fish)$/);
  // Rain can water the first bed before the farmer gets there.
  if (await hud.getAttribute("data-goal") === "water") {
    await expect(hud).toContainText("Water your seeds");
    await use("can");
  }
  await expect(hud).toHaveAttribute("data-goal", "ray-fish");
  await expect.poll(async () => (await farm(context)).units.map(unit => unit.stock)).toContain("radish");
});

test("Ray walks from the first crop to the dock, and the farmer can pause and resume", async ({ context, page }) => {
  await farmAt(context, page, PLANTED);
  await openSave(page, { hour: 9 });
  const hud = page.getByTestId("ray-hud");
  await expect(hud).toHaveAttribute("data-goal", "ray-fish");
  await expect(hud.getByRole("status")).toContainText("Rod");
  await hud.getByRole("button", { name: "Fish later" }).click();
  await expect(hud.getByRole("status")).toContainText("trunk");
  await hud.getByRole("button", { name: "Farm guide" }).click();
  await menu(page).getByRole("button", { name: /explore on my own/ }).click();
  await closeGuide(page);
  await expect(hud).not.toHaveAttribute("data-goal", "ray-timber");
  await openGuide(page);
  await menu(page).getByRole("button", { name: "Walk with Ray again" }).click();
  await closeGuide(page);
  await expect(hud).toHaveAttribute("data-goal", "ray-timber");
  const timber = hud.getByRole("button", { name: "The first post" });
  if (await timber.getAttribute("aria-expanded") === "false") await timber.click();
  await hud.getByRole("button", { name: "I know the axe" }).click();
  await hud.getByRole("button", { name: "Practice free" }).click();
  await page.locator(".sa-hunt-bar.is-shot").getByRole("button", { name: "Done" }).click();
  await expect(hud).toHaveAttribute("data-goal", "ray-barn");
  await expect(hud.getByRole("status")).toContainText("Livestock");
  await hud.getByRole("button", { name: "What about feed?" }).click();
  await expect(hud.getByRole("status")).toContainText("Cora");
});

test("Ray gives his hen in person after the coop, the favour and a handful of wheat", async ({ context, page, playwright, baseURL }) => {
  const id = await farmAt(context, page, [...PLANTED, "pick"]);
  const admin = await playwright.request.newContext({ baseURL });
  await unlockAdmin(admin);
  await setGold(admin, (await farm(context)).profile, 5_000);
  await admin.dispose();
  await give(context, id, "wood", 50);
  await enableClock(context);
  await act(context, { action: "begin-day" });
  await act(context, { action: "buy-seed", crop: "wheat", quantity: 4 });
  const beds = new Map(grassRun(10).map(t => mapToSoilTile(t.tx, t.ty)).map(t => [`${t.tx}:${t.ty}`, t]));
  for (const bed of [...beds.values()].slice(0, 4)) {
    await act(context, { action: "place-soil-tile", ...bed });
    await act(context, { action: "stock", stock: "wheat", ...bed });
  }
  expect((await advance(context, WHEAT_RIPENS_MS)).ok()).toBe(true);
  await act(context, { action: "collect" });
  const wheat = (await farm(context)).inventory.wheat;
  expect(wheat).toBeGreaterThan(1);
  const spot = () => {
    for (let ty = 25; ty < 55; ty++) for (let tx = 8; tx < 39; tx++) {
      const sides = [0, 1, 2, 3].map(dx => ({ tx: tx + dx, ty: ty - 1 }));
      const tiles = [...sides, ...buildingTiles("coop", tx, ty), doorTile("coop", tx, ty)!];
      if (tiles.every(t => isFenceableMapTile(t.tx, t.ty) && !isWildMapTile(t.tx, t.ty))
          && !placementProblemForArea("homestead", "coop", tx, ty, [])) return { tx, ty, sides };
    }
    throw new Error("No spot for the coop");
  };
  const { tx, ty, sides } = spot();
  await act(context, { action: "buy-building", area: "homestead", kind: "coop", tx, ty });
  for (const at of sides) await act(context, { action: "place-fence", ...at });
  const gold = (await farm(context)).profile.goldBalance;
  await openSave(page, { hour: 9 });
  const hud = page.getByTestId("ray-hud");
  const rayPoint = () => page.evaluate(() => (window as unknown as { __stackacres: { scene: {
    npcPoint(name: string): { x: number; y: number } | null;
  } } }).__stackacres.scene.npcPoint("ray"));
  const talk = async (name: RegExp) => {
    await expect(async () => {
      const at = await rayPoint();
      if (!at) throw new Error("Ray is out of sight");
      await tapSettledWorld(page, { x: at.x, y: at.y - 11 });
      await page.getByRole("button", { name }).click({ timeout: 2500 });
    }).toPass({ timeout: 15_000 });
  };
  await expect(hud).toHaveAttribute("data-goal", "ray-favour");
  await talk(/What do you need/);
  await expect(hud).toHaveAttribute("data-goal", "ray-offer");
  await talk(/Feed her 1 Wheat/);
  await expect.poll(async () => (await farm(context)).units.filter(u => u.stock === "hen")).toHaveLength(1);
  await openSave(page, { hour: 9 });
  await expect(hud.getByRole("button", { name: /^About / })).toBeVisible();
  expect(await farm(context)).toMatchObject({ profile: { goldBalance: gold }, inventory: { wheat: wheat - 1 }, rayHen: "given" });
  await expect.poll(rayPoint).toBeNull();
  await openGuide(page);
  await menu(page).getByRole("tab", { name: "People" }).click();
  await expect(menu(page).getByText("Retired bricklayer · Town Square")).toBeVisible();
  await closeGuide(page);
  await standAt(page, "city", { x: 764, y: 740 });
  await expect.poll(rayPoint).not.toBeNull();
});

test("after pausing the walk Ray waits for a tap", async ({ context, page }) => {
  await farmAt(context, page, PLANTED, true);
  await openSave(page, { hour: 9 });
  const hud = page.getByTestId("ray-hud");
  await expect(hud.getByRole("button", { name: "Ray’s hint" })).toHaveAttribute("aria-expanded", "false");
  await hud.getByRole("button").click();
  await expect(hud.getByRole("status")).toContainText("seed");
});

test("reading a community lead directly in People clears the HUD", async ({ context, page }) => {
  await farmAt(context, page, [...PLANTED, "pick"], true);
  await openSave(page, { hour: 9 });
  const hud = page.getByTestId("ray-hud");
  await expect(hud).toBeVisible();
  await openGuide(page);
  await menu(page).getByRole("tab", { name: "People" }).click();
  await expect(menu(page).getByRole("region", { name: "Word from Ray" })).toBeVisible();
  await closeGuide(page);
  await expect(hud).toHaveCount(0);
});

test("a community lead opens People and stays quiet after reloading the same farm", async ({ context, page }) => {
  await farmAt(context, page, [...PLANTED, "pick"], true);
  await openSave(page, { hour: 9 });
  const hud = page.getByTestId("ray-hud");
  await expect(hud.getByRole("button", { name: /^About / })).toHaveAttribute("aria-expanded", "false");
  await hud.getByRole("button").click();
  const clue = await hud.getByRole("status").innerText();
  await hud.getByRole("button", { name: "People" }).click();
  await expect(menu(page).getByRole("region", { name: "Word from Ray" })).toContainText(clue);
  await expect(menu(page).getByRole("tab", { name: "People" })).toHaveAttribute("aria-selected", "true");
  await closeGuide(page);
  await expect(hud).toHaveCount(0);
  await openSave(page, { hour: 9 });
  await openGuide(page);
  await expect(goal(page)).toBeVisible();
  await expect(hud).toHaveCount(0);
});

test("the guide and signs lead to the first sale, and a double tap sells only what was tapped", async ({ context, page }) => {
  const id = await farmAt(context, page, PLANTED, true);
  await enableClock(context);
  await act(context, { action: "begin-day" });
  for (const square of grassRun(3)) {
    const bed = mapToSoilTile(square.tx, square.ty);
    await act(context, { action: "place-soil-tile", ...bed });
    await act(context, { action: "stock", stock: "radish", ...bed });
  }
  for (const unit of (await farm(context)).units) await act(context, { action: "water", unitId: unit.id });
  expect((await advance(context, 2 * STACKACRES_DAY_MS)).ok()).toBe(true);
  await act(context, { action: "collect" });
  const harvest = await farm(context);
  const quantity = harvest.inventory.radish;
  expect(quantity).toBeGreaterThanOrEqual(3);
  await give(context, id, "wood", 10);

  await openSave(page, { hour: 9 });
  await openGuide(page);
  await expect(goal(page)).toHaveAttribute("data-goal", "selling-license");
  await closeGuide(page);
  await standAt(page, "homestead", { x: 496, y: 344 });
  await expect(sign(page, "roadside")).toHaveText("Town Square");
  await standAt(page, "city", doorOf("city", "postoffice"));
  await expect(sign(page, "postoffice")).toHaveText("Post Office");

  await tapCounter(page, "postoffice", "postoffice-counter");
  const board = page.getByRole("dialog", { name: "Supply Board" });
  await board.getByRole("button", { name: /Get selling license/ }).click();
  await expect(board).toContainText("Licensed.");
  await board.getByRole("button", { name: "Done" }).click();

  // The mat is drawn on the room's side of the door, and it is what people tap to leave.
  const door = exitOf("postoffice", "city");
  await tapSettledWorld(page, { x: door.x + door.w / 2, y: door.y - 10 });
  await expect.poll(() => page.evaluate(() => (window as unknown as { __stackacres: { scene: { areaName: string } } }).__stackacres.scene.areaName)).toBe("city");
  await standAt(page, "city", { x: 824, y: 728 });
  await expect(sign(page, "market-booth")).toHaveText("Your Booth");
  await sign(page, "market-booth").click();
  const store = page.getByRole("dialog", { name: "Market Booth" });
  await store.getByRole("button", { name: /Build booth/ }).click();
  await store.getByRole("button", { name: new RegExp(`^Sell all ${quantity}\\b`) }).dblclick();
  await expect(store.locator(".sa-stock-card", { hasText: "Radish" })).toHaveCount(0);
  await expect(store.getByTestId("first-sale")).toContainText(`+${quantity * 2}`);
  const after = await farm(context);
  expect(after.inventory.radish ?? 0).toBe(0);
  expect(after.profile.goldBalance - harvest.profile.goldBalance).toBe(quantity * 2);
  expect(after.inventory.wood).toBe(5);
  await store.getByRole("button", { name: "Close" }).click();

  await expect(sign(page, "stall:2")).toHaveText("Cora’s Seeds");
  await openGuide(page);
  await expect(goal(page)).toHaveAttribute("data-goal", "seed");
});

test("the sign leads into the Workshop wherever the player built it", async ({ context, page, playwright, baseURL }) => {
  const id = await farmAt(context, page, FIRST_DAYS_ITEMS.map((item) => item.id), true);
  const admin = await playwright.request.newContext({ baseURL });
  await unlockAdmin(admin);
  await setGold(admin, (await farm(context)).profile, 5_000);
  await admin.dispose();
  await give(context, id, "wood", 60);
  await give(context, id, "stone", 12);
  await act(context, { action: "buy-building", area: "homestead", kind: "woodshed", ...workshopSpot() });

  await openSave(page, { hour: 9 });
  await openGuide(page);
  await expect(goal(page)).toHaveAttribute("data-goal", "loaf");
  await closeGuide(page);
  await expect(page.locator("[data-gate-pointer]")).toHaveText(["Workshop"]);
  await sign(page, "workshop:yard").click();
  await expect.poll(() => page.evaluate(() => (window as unknown as { __stackacres: { scene: { areaName: string } } }).__stackacres.scene.areaName), { timeout: 30_000 }).toBe("workshop");
});

test("with the Oven next to build, the sign leads to the front door", async ({ context, page, playwright, baseURL }) => {
  const id = await farmAt(context, page, FIRST_DAYS_ITEMS.map((item) => item.id), true);
  const admin = await playwright.request.newContext({ baseURL });
  await unlockAdmin(admin);
  await setGold(admin, (await farm(context)).profile, 5_000);
  await admin.dispose();
  await give(context, id, "wood", 60);
  await give(context, id, "stone", 12);
  await act(context, { action: "buy-building", area: "homestead", kind: "woodshed", ...workshopSpot() });
  await act(context, { action: "place-machine", kind: "mill" });

  await openSave(page, { hour: 9 });
  await standAt(page, "homestead", { x: 168, y: 680 });
  await expect(page.locator("[data-gate-pointer]")).toHaveText(["Home"]);
  await sign(page, "farmhouse").click();
  await expect.poll(() => page.evaluate(() => (window as unknown as { __stackacres: { scene: { areaName: string } } }).__stackacres.scene.areaName), { timeout: 30_000 }).toBe("farmhouse");
});

test("while the wheat grows, the guide offers a paid job and counts the mornings", async ({ context, page, playwright, baseURL }) => {
  const id = await farmAt(context, page, FIRST_DAYS_ITEMS.map((item) => item.id), true);
  const admin = await playwright.request.newContext({ baseURL });
  await unlockAdmin(admin);
  await setGold(admin, (await farm(context)).profile, 5_000);
  await admin.dispose();
  await give(context, id, "wood", 60);
  await give(context, id, "stone", 12);
  await act(context, { action: "buy-building", area: "homestead", kind: "woodshed", ...workshopSpot() });
  await act(context, { action: "place-machine", kind: "mill" });
  await act(context, { action: "place-machine", kind: "oven" });
  await act(context, { action: "begin-day" });
  await act(context, { action: "buy-seed", crop: "wheat", quantity: 1 });
  // Ray's seeds go in beside it and are watered: a dry bed or a seed in hand would come before any job.
  const beds = new Map(grassRun(8).map((t) => mapToSoilTile(t.tx, t.ty)).map((t) => [`${t.tx}:${t.ty}`, t]));
  const stocks = ["wheat", "radish", "radish", "radish"];
  expect(beds.size).toBeGreaterThanOrEqual(stocks.length);
  for (const [i, bed] of [...beds.values()].slice(0, stocks.length).entries()) {
    await act(context, { action: "place-soil-tile", ...bed });
    await act(context, { action: "stock", stock: stocks[i], ...bed });
  }
  for (const { id: unitId, stock } of (await farm(context)).units) if (stock === "radish") await act(context, { action: "water", unitId });

  // The farm has already made its first sale.
  await give(context, id, "wood", 6);
  await act(context, { action: "selling-license" });
  await act(context, { action: "build-market-booth" });
  await act(context, { action: "sell", buyer: "market-booth", item: "wood", quantity: 1, key: crypto.randomUUID() });
  await openSave(page, { hour: 9 });
  await openGuide(page);
  await expect(goal(page)).toContainText(/Your wheat is ripe in \d mornings/);
  // Which jobs came up depends on the farm, and one it cannot do today is left out.
  const step = await goal(page).getAttribute("data-goal");
  test.skip(step === "wheat", "neither of today's jobs can be done on this farm yet");
  expect(step).toMatch(/^job:(easy|steady)_(chop|mine|fish|visit)/);
  await goal(page).getByRole("button", { name: "Open the Farm Board" }).click();
  await expect(page.getByRole("tab", { name: "Board" })).toHaveAttribute("aria-selected", "true");
  await expect(page.getByRole("heading", { name: /Farm Board/ })).toBeVisible();
});

test("Ray's sign walks the farmer over to him, and is gone once they meet", async ({ context, page }) => {
  await admitGuest(context);
  await openSave(page, { hour: 10 });
  await standAt(page, "homestead", { x: 980, y: 690 });
  // Which jobs a farm draws is not up to the test, so the goal is set by hand once the farm has settled.
  await expect(async () => {
    await page.evaluate(() => (window as unknown as { __stackacres: { scene: { setTownGoal(tag: string): void } } }).__stackacres.scene.setTownGoal("ray"));
    await expect(sign(page, "ray")).toBeVisible({ timeout: 1_000 });
  }).toPass({ timeout: 20_000 });
  // He is on the move, and his sign with him.
  await sign(page, "ray").dispatchEvent("click");
  await expect(page.getByRole("button", { name: "Give a gift" })).toBeVisible({ timeout: 20_000 });
  await expect(sign(page, "ray")).toHaveCount(0);
});
