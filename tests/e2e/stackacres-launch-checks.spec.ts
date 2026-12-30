import { expect, test, type BrowserContext } from "./fixtures";
import { farmFixture, grantAccess, setGold, unlockAdmin } from "./farm";
import { STACKACRES_DAY_MS } from "../../lib/stackacres/clock";
import { isHoeableMapTile, isWildMapTile, mapToSoilTile } from "../../lib/stackacres/hoeable";
import { HOMESTEAD_MAP_HEIGHT, HOMESTEAD_MAP_WIDTH } from "../../lib/stackacres/homestead-ground";
import type { StackAcresMachineSnapshot } from "../../lib/stackacres/machines";

const BEDS: { tx: number; ty: number }[] = [];
for (let my = 0; my < HOMESTEAD_MAP_HEIGHT && BEDS.length < 12; my += 1) {
  for (let mx = 0; mx < HOMESTEAD_MAP_WIDTH && BEDS.length < 12; mx += 1) {
    if (isHoeableMapTile(mx, my) && !isWildMapTile(mx, my)) BEDS.push(mapToSoilTile(mx, my));
  }
}

const WHEAT_RIPENS_MS = 5 * STACKACRES_DAY_MS;

interface Farm {
  profile: { goldBalance: number };
  inventory: Record<string, number>;
  machines: StackAcresMachineSnapshot[];
  contract: { id: string; item: string; quantity: number; goldReward: number; status: string } | null;
  units: { id: string; stock: string }[];
}

async function admit(context: BrowserContext): Promise<string> {
  const { profile } = (await (await context.request.post("/api/profile")).json()) as {
    profile: { id: string; goldBalance: number };
  };
  await unlockAdmin(context.request);
  await grantAccess(context.request, profile.id);
  await setGold(context.request, profile, 400_000);
  return profile.id;
}

const act = (context: BrowserContext, data: Record<string, unknown>) => context.request.post("/api/stackacres/actions", { data });

async function must(context: BrowserContext, data: Record<string, unknown>) {
  const response = await act(context, data);
  expect(response.ok(), `${String(data.action)} -> ${response.status()} ${await response.text()}`).toBe(true);
  return response;
}

async function read(context: BrowserContext): Promise<Farm> {
  const response = await context.request.get("/api/stackacres");
  expect(response.ok()).toBe(true);
  return (await response.json()) as Farm;
}

function onlyMill(farm: Farm) {
  const mills = farm.machines.filter((machine) => machine.kind === "mill");
  expect(mills).toHaveLength(1);
  return mills[0];
}

async function grant(context: BrowserContext, profileId: string, item: string, delta: number) {
  const response = await context.request.post("/api/admin/stackacres-items", { data: { profileId, item, delta } });
  expect(response.ok(), `grant ${item} -> ${response.status()} ${await response.text()}`).toBe(true);
}

async function enableClock(context: BrowserContext) {
  const adminCookies = (await context.cookies()).filter((cookie) => cookie.path === "/api/admin");
  await context.addCookies(adminCookies.map((cookie) => ({ ...cookie, path: "/api/dev" })));
  const status = await context.request.get("/api/dev/chrono-delorean");
  test.skip(!status.ok(), "Start the server with CHRONO_DELOREAN_MODE=1 to move its clock");
}

const advance = (context: BrowserContext, ms: number) =>
  context.request.post("/api/dev/chrono-delorean", { data: { op: "advance", deltaMs: ms } });

test("the Mill takes 15 Wood once, survives a refresh, and a double tap builds one", async ({ context }) => {
  const id = await admit(context);

  await grant(context, id, "wood", 14);
  const short = await act(context, { action: "place-machine", kind: "mill" });
  expect(short.ok(), "a Mill with 14 Wood is refused").toBe(false);
  const refused = await read(context);
  expect(refused.inventory.wood).toBe(14);
  expect(refused.machines.filter((machine) => machine.kind === "mill")).toHaveLength(0);

  await grant(context, id, "wood", 1);
  const goldBefore = (await read(context)).profile.goldBalance;
  const taps = await Promise.all([
    act(context, { action: "place-machine", kind: "mill" }),
    act(context, { action: "place-machine", kind: "mill" }),
  ]);
  expect(taps.filter((tap) => tap.ok()), "exactly one of two simultaneous taps lands").toHaveLength(1);

  const built = await read(context);
  expect(built.inventory.wood ?? 0, "15 Wood left once").toBe(0);
  expect(built.machines.filter((machine) => machine.kind === "mill")).toHaveLength(1);
  expect(goldBefore - built.profile.goldBalance, "the Mill's Gold left once").toBe(200);

  const refreshed = await read(context);
  expect(refreshed.machines.filter((machine) => machine.kind === "mill")).toHaveLength(1);
});

test("refused actions spend nothing", async ({ context }) => {
  await admit(context);
  const before = await read(context);

  expect((await act(context, { action: "sell", buyer: "grain-elevator", item: "flour", quantity: 1, key: crypto.randomUUID() })).ok(), "selling what you do not hold").toBe(false);
  expect((await act(context, { action: "sell", buyer: "general-store", item: "wood", quantity: 5, key: crypto.randomUUID() })).ok(), "selling Wood you do not hold").toBe(false);
  expect((await act(context, { action: "place-machine", kind: "mill" })).ok(), "a Mill with no Wood").toBe(false);
  expect((await act(context, { action: "place-machine", kind: "loom" })).ok(), "a Loom with no Wood").toBe(false);

  const after = await read(context);
  expect(after.profile.goldBalance).toBe(before.profile.goldBalance);
  expect(after.inventory).toEqual(before.inventory);
  expect(after.machines).toEqual(before.machines);
});

test("a double-tapped sale pays once and never goes negative", async ({ context }) => {
  const id = await admit(context);

  await grant(context, id, "wood", 2);
  const start = (await read(context)).profile.goldBalance;
  const taps = await Promise.all([
    act(context, { action: "sell", buyer: "general-store", item: "wood", quantity: 2, key: crypto.randomUUID() }),
    act(context, { action: "sell", buyer: "general-store", item: "wood", quantity: 2, key: crypto.randomUUID() }),
  ]);
  expect(taps.filter((tap) => tap.ok()), "exactly one of two simultaneous sales lands").toHaveLength(1);
  const doubled = await read(context);
  const paid = doubled.profile.goldBalance - start;
  expect(paid).toBeGreaterThan(0);
  expect(doubled.inventory.wood ?? 0).toBe(0);

  await grant(context, id, "wood", 2);
  await must(context, { action: "sell", buyer: "general-store", item: "wood", quantity: 2, key: crypto.randomUUID() });
  expect((await read(context)).profile.goldBalance - doubled.profile.goldBalance).toBe(paid);
});

test("crops ripen and the Mill finishes while the player is away, and a contract pays once", async ({ context }) => {
  const id = await admit(context);
  await enableClock(context);

  await grant(context, id, "wood", 15);
  await must(context, { action: "place-machine", kind: "mill" });

  await farmFixture(context, "flour-contract");
  const order = (await read(context)).contract;
  expect(order).toMatchObject({ item: "flour", quantity: 2, status: "open" });
  const wheatNeeded = order!.quantity * 3;

  await must(context, { action: "buy-seed", crop: "wheat", quantity: wheatNeeded });
  for (const bed of BEDS.slice(0, wheatNeeded)) {
    await must(context, { action: "place-soil-tile", ...bed });
    await must(context, { action: "stock", stock: "wheat", ...bed });
  }
  const sown = await read(context);
  expect(sown.inventory.wheat ?? 0, "nothing is ripe the moment it is sown").toBe(0);

  expect((await advance(context, WHEAT_RIPENS_MS)).ok()).toBe(true);
  await must(context, { action: "collect" });
  const harvested = await read(context);
  expect(harvested.inventory.wheat ?? 0, "the crop ripened while away").toBeGreaterThanOrEqual(wheatNeeded);

  let milled = harvested;
  for (let batch = 1; batch <= order!.quantity; batch += 1) {
    await must(context, { action: "process", recipe: "flour" });
    expect((await advance(context, 60 * 1000)).ok()).toBe(true);
    await must(context, { action: "work" });
    milled = await read(context);
    expect(milled.inventory.wheat ?? 0).toBe(harvested.inventory.wheat - 3 * batch);
    expect(milled.inventory.flour, "each completed batch adds one Flour").toBe(batch);
  }

  const flourBefore = milled.inventory.flour ?? 0;
  const goldBefore = milled.profile.goldBalance;
  const replaced = await act(context, { action: "fulfill-contract", contractId: crypto.randomUUID() });
  expect(replaced.status(), "an old board cannot settle the new order").toBe(409);
  const unchanged = await read(context);
  expect(unchanged.inventory.flour).toBe(flourBefore);
  expect(unchanged.profile.goldBalance).toBe(goldBefore);
  expect(unchanged.contract?.id).toBe(order!.id);

  const handed = await Promise.all([
    act(context, { action: "fulfill-contract", contractId: order!.id }),
    act(context, { action: "fulfill-contract" }),
  ]);
  expect(handed.filter((hand) => hand.ok()), "the order is filled once").toHaveLength(1);
  const paid = await read(context);
  expect(paid.inventory.flour ?? 0, "the goods left once").toBe(flourBefore - order!.quantity);
  expect(paid.profile.goldBalance - goldBefore, "the posted reward arrived once").toBe(order!.goldReward);
});

test("a full pen refuses the next animal with a reason and keeps the Gold", async ({ context }) => {
  await admit(context);
  for (let animal = 0; animal < 3; animal += 1) await must(context, { action: "buy-stock", stock: "pig" });
  const full = await read(context);
  expect(full.units.filter((unit) => unit.stock === "pig")).toHaveLength(3);

  const fourth = await act(context, { action: "buy-stock", stock: "pig" });
  expect(fourth.ok()).toBe(false);
  expect(((await fourth.json()) as { error?: string }).error, "the refusal says something").toBeTruthy();
  const after = await read(context);
  expect(after.units.filter((unit) => unit.stock === "pig")).toHaveLength(3);
  expect(after.profile.goldBalance).toBe(full.profile.goldBalance);
});

test("the same intent key sent twice buys one animal", async ({ context }) => {
  await admit(context);
  const before = await read(context);
  const key = "launch-check-replay-0001";
  await must(context, { action: "buy-stock", stock: "cattle", key });
  await act(context, { action: "buy-stock", stock: "cattle", key });
  const after = await read(context);
  expect(after.units.filter((unit) => unit.stock === "cattle")).toHaveLength(1);
  const spent = before.profile.goldBalance - after.profile.goldBalance;
  expect(spent, "debited once").toBeGreaterThan(0);

  await must(context, { action: "buy-stock", stock: "cattle", key: "launch-check-replay-0002" });
  expect(after.profile.goldBalance - (await read(context)).profile.goldBalance).toBe(spent);
});

test("double taps on sowing, harvesting and milling each land once", async ({ context }) => {
  const id = await admit(context);
  await enableClock(context);
  const bed = BEDS[0];

  await grant(context, id, "wood", 15);
  await must(context, { action: "place-machine", kind: "mill" });
  await must(context, { action: "place-soil-tile", ...bed });
  await must(context, { action: "buy-seed", crop: "wheat", quantity: 3 });

  const sows = await Promise.all([
    act(context, { action: "stock", stock: "wheat", ...bed }),
    act(context, { action: "stock", stock: "wheat", ...bed }),
  ]);
  expect(sows.filter((sow) => sow.ok()), "one bed takes one seed").toHaveLength(1);
  const planted = (await read(context)).units.filter((unit) => unit.stock === "wheat");
  expect(planted).toHaveLength(1);

  // Guarantee enough Wheat for two batches even without a critical harvest.
  await must(context, { action: "place-soil-tile", ...BEDS[1] });
  await must(context, { action: "stock", stock: "wheat", ...BEDS[1] });
  expect((await advance(context, WHEAT_RIPENS_MS)).ok()).toBe(true);
  const picks = await Promise.all([
    act(context, { action: "collect", unitIds: [planted[0].id] }),
    act(context, { action: "collect", unitIds: [planted[0].id] }),
  ]);
  expect(picks.filter((pick) => pick.ok()), "one harvest pays").toHaveLength(1);
  expect((await read(context)).inventory.wheat ?? 0).toBeGreaterThanOrEqual(3);
  await must(context, { action: "collect" });
  const harvested = await read(context);
  const wheat = harvested.inventory.wheat ?? 0;
  expect(wheat).toBeGreaterThanOrEqual(6);
  expect(onlyMill(harvested).status).toBe("idle");

  const batches = await Promise.all([
    act(context, { action: "process", recipe: "flour" }),
    act(context, { action: "process", recipe: "flour" }),
  ]);
  expect(batches.map((batch) => batch.status()).sort(), "one start and one conflict").toEqual([200, 409]);
  const running = await read(context);
  expect(running.inventory.wheat ?? 0).toBe(wheat - 3);
  expect(running.inventory.flour ?? 0).toBe(0);
  expect(onlyMill(running)).toMatchObject({ status: "working", recipeId: "flour", unitsProcessing: 1 });

  expect((await advance(context, 60 * 1000)).ok()).toBe(true);
  await must(context, { action: "work" });
  const milled = await read(context);
  expect(milled.inventory.wheat ?? 0).toBe(wheat - 3);
  expect(milled.inventory.flour).toBe(1);
  expect(onlyMill(milled).status).toBe("idle");
});
