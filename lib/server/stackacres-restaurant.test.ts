import { randomUUID } from "crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { bakeryOrder, pourTime } from "@/lib/stackacres/bakery";
import { STACKACRES_DAY_MS as DAY, STACKACRES_HOUR_MS as HOUR } from "@/lib/stackacres/clock";
import { hiringFee } from "@/lib/stackacres/grocery-crew";
import { RESTAURANT_PRICE, newRestaurant, nextPaidOrder } from "@/lib/stackacres/restaurant";
import { RESTAURANT_ITEMS, STARTING_RESTAURANT_LAYOUT, restaurantLayoutProblem, restaurantPlan } from "@/lib/stackacres/restaurant-layout";
import { DISH_IDS, deliveryPrice } from "@/lib/stackacres/restaurant-menu";
import { MAX_PAID_ORDERS, SERVICE, YOU, cookSeed, orderWage } from "@/lib/stackacres/restaurant-shift";
import { storePerson } from "@/lib/stackacres-td/store-cast";
import { creditGoldByProfile, ensureProfile } from "./profile-store";
import { withStackAcresSaveSlot } from "./stackacres-save-slot-context";
import { __resetStackAcresForTest } from "./stackacres-store";
import { adjustStackAcresInventory, readStackAcresInventory } from "./stackacres-store";
import { heldMemory } from "./stackacres-memory";
import { __resetStackAcresRestaurantForTest, createRestaurant, readRestaurant, writeRestaurant } from "./stackacres-restaurant-store";
import {
  assignStackAcresRestaurantWorker,
  attendStackAcresRestaurant,
  buyStackAcresRestaurant,
  buyStackAcresRestaurantItem,
  collectStackAcresRestaurantTill,
  dropStackAcresCooking,
  finishStackAcresCooking,
  fireStackAcresRestaurantWorker,
  hireStackAcresRestaurantWorker,
  placeStackAcresRestaurantItem,
  pickUpStackAcresRestaurantPlate,
  readStackAcres,
  runStackAcresAction,
  setStackAcresRestaurantMenu,
  serveStackAcresRestaurantPlate,
  startStackAcresCooking,
  stockStackAcresDisplay,
  stockStackAcresRestaurant,
  workStackAcresKitchen,
} from "./stackacres-service";

vi.mock("server-only", () => ({}));

const DAY0 = Math.floor(Date.parse("2026-12-20T12:00:00Z") / DAY) * DAY;
const at = (hour: number, day = 0) => new Date(DAY0 + day * DAY + hour * HOUR);

async function owner(gold = 1_000_000) {
  const token = randomUUID();
  const { id } = await ensureProfile(token);
  await creditGoldByProfile(id, gold);
  await workStackAcresKitchen(token, at(8), "restaurant", "shop");
  await buyStackAcresRestaurant(token, at(8));
  return { token, id };
}
const balance = async (token: string) => (await ensureProfile(token)).goldBalance;

beforeEach(() => {
  __resetStackAcresForTest();
  __resetStackAcresRestaurantForTest();
});

describe("owning the restaurant", () => {
  it("refits legacy bakeries on read, retaining purchases and a reachable active order", async () => {
    const id = randomUUID();
    const old = newRestaurant(id, at(8).getTime(), "bakery");
    old.layout = [...STARTING_RESTAURANT_LAYOUT, { id: "purchase", kind: "piano", tx: 28, ty: 15 }];
    old.shift.tickets = [{ id: "order", seat: "chair-4", guest: "rhea", dish: "bread", step: "serve", by: YOU, scores: {}, orderedAt: 1, from: 1, until: 100 }];
    await createRestaurant(id, old);
    const fitted = (await readRestaurant(id, "bakery"))!;
    expect(fitted.layout.map((item) => item.id)).toEqual(old.layout.map((item) => item.id));
    expect(fitted.layout.at(-1)).toMatchObject({ id: "purchase", tx: null, ty: null });
    expect(restaurantLayoutProblem(fitted.layout, [], "bakery")).toBeNull();
    expect(restaurantPlan(fitted.layout, "bakery").seats.some((s) => s.id === fitted.shift.tickets[0].seat)).toBe(true);
    expect(fitted.version).toBe(0);
    expect(await writeRestaurant(id, 0, fitted)).toBe(true);
    expect((await readRestaurant(id, "bakery"))?.layout).toEqual(fitted.layout);
  });

  it("sells once, for its price", async () => {
    const token = randomUUID();
    const { id } = await ensureProfile(token);
    await creditGoldByProfile(id, 200_000);
    const before = await balance(token);
    expect((await readStackAcres(token, at(8))).restaurant).toMatchObject({ owned: false, state: null, price: RESTAURANT_PRICE });
    await workStackAcresKitchen(token, at(8), "restaurant", "shop");
    expect((await buyStackAcresRestaurant(token, at(8))).restaurant.owned).toBe(true);
    await expect(buyStackAcresRestaurant(token, at(8))).rejects.toMatchObject({ status: 409 });
    expect(await balance(token)).toBe(before - RESTAURANT_PRICE);
  });

  it("refuses everything until it is bought, and takes nothing", async () => {
    const token = randomUUID();
    const { id } = await ensureProfile(token);
    await adjustStackAcresInventory(id, "flour", 3);
    const before = await balance(token);
    await expect(stockStackAcresRestaurant(token, { item: "flour", quantity: 3, from: "pack" }, at(8))).rejects.toMatchObject({ status: 404 });
    await expect(buyStackAcresRestaurantItem(token, { kind: "palm", tx: 9, ty: 9 }, at(8))).rejects.toMatchObject({ status: 404 });
    await expect(attendStackAcresRestaurant(token, at(8))).rejects.toMatchObject({ status: 404 });
    expect((await readStackAcresInventory(id)).flour).toBe(3);
    expect(await balance(token)).toBe(before);
  });

  it("hires off the Market's board for the Market's fee, into a role", async () => {
    const { token } = await owner();
    const [name] = (await readStackAcres(token, at(8))).restaurant.applicants;
    const before = await balance(token);
    const view = await hireStackAcresRestaurantWorker(token, { name, role: "cook" }, at(8));
    expect(await balance(token)).toBe(before - hiringFee(storePerson(name)!));
    expect(view.restaurant.state?.staff).toEqual([{ name, role: "cook" }]);
    expect(view.restaurant.applicants).not.toContain(name);
    await expect(hireStackAcresRestaurantWorker(token, { name, role: "host" }, at(8))).rejects.toMatchObject({ status: 409 });
    expect((await assignStackAcresRestaurantWorker(token, { name, role: "server" }, at(8))).restaurant.state?.staff[0].role).toBe("server");
    expect((await fireStackAcresRestaurantWorker(token, { name }, at(8))).restaurant.state?.staff).toEqual([]);
  });

  it("stocks the fridge from the pack or by delivery, and gives back what won't fit", async () => {
    const { token, id } = await owner();
    await adjustStackAcresInventory(id, "flour", 400);
    const start = await balance(token);
    await stockStackAcresRestaurant(token, { item: "flour", quantity: 290, from: "pack" }, at(8));
    await expect(stockStackAcresRestaurant(token, { item: "flour", quantity: 11, from: "pack" }, at(8))).rejects.toMatchObject({ status: 409 });
    expect((await readStackAcresInventory(id)).flour).toBe(110);
    const view = await stockStackAcresRestaurant(token, { item: "potato", quantity: 5, from: "market" }, at(8));
    expect(view.restaurant.state?.fridge).toEqual({ flour: 290, potato: 5 });
    expect(await balance(token)).toBe(start - 5 * deliveryPrice("potato")!);
    await expect(stockStackAcresRestaurant(token, { item: "potato", quantity: 6, from: "market" }, at(8))).rejects.toMatchObject({ status: 409 });
    await expect(stockStackAcresRestaurant(token, { item: "meat", quantity: 1, from: "market" }, at(8))).rejects.toMatchObject({ status: 400 });
    expect(await balance(token)).toBe(start - 5 * deliveryPrice("potato")!);
  });

  it("charges for furniture once and refunds a piece that can't go there", async () => {
    const { token } = await owner();
    const start = await balance(token);
    const bought = await buyStackAcresRestaurantItem(token, { kind: "palm", tx: 9, ty: 9 }, at(8));
    const palm = bought.restaurant.state!.layout.at(-1)!;
    await expect(buyStackAcresRestaurantItem(token, { kind: "stove", tx: 9, ty: 9 }, at(8))).rejects.toMatchObject({ status: 409 });
    expect(await balance(token)).toBe(start - RESTAURANT_ITEMS.palm.gold);
    const stored = await placeStackAcresRestaurantItem(token, { id: palm.id, to: null }, at(8));
    expect(stored.restaurant.state?.layout.find((piece) => piece.id === palm.id)).toMatchObject({ tx: null, ty: null });
    expect(await balance(token)).toBe(start - RESTAURANT_ITEMS.palm.gold);
  });

  it("leaves the menu and floor alone during a shift, and lets the fridge be filled", async () => {
    const { token, id } = await owner();
    await adjustStackAcresInventory(id, "flour", 20);
    await setStackAcresRestaurantMenu(token, { shift: "lunch", dishes: ["bread"] }, at(8));
    await stockStackAcresRestaurant(token, { item: "flour", quantity: 10, from: "pack" }, at(8));
    await expect(setStackAcresRestaurantMenu(token, { shift: "lunch", dishes: [] }, at(12))).rejects.toMatchObject({ status: 409 });
    await expect(buyStackAcresRestaurantItem(token, { kind: "palm", tx: 9, ty: 9 }, at(12))).rejects.toMatchObject({ status: 409 });
    const before = (await readRestaurant(id))!.fridge.flour ?? 0;
    const open = await stockStackAcresRestaurant(token, { item: "potato", quantity: 5, from: "market" }, at(12));
    const { fridge } = (await stockStackAcresRestaurant(token, { item: "flour", quantity: 4, from: "pack" }, at(12))).restaurant.state!;
    expect(open.restaurant.state!.fridge.potato).toBe(5);
    expect(fridge.potato).toBe(5);
    expect(fridge.flour).toBeLessThanOrEqual(before + 4);
    expect(fridge.flour).toBeGreaterThan(4);
    expect((await readStackAcresInventory(id)).flour).toBe(6);
  });
});

describe("working a shift", () => {
  async function lunch() {
    const { token, id } = await owner();
    await adjustStackAcresInventory(id, "flour", 50);
    await setStackAcresRestaurantMenu(token, { shift: "lunch", dishes: ["bread"] }, at(8));
    await stockStackAcresRestaurant(token, { item: "flour", quantity: 50, from: "pack" }, at(8));
    await attendStackAcresRestaurant(token, at(10.9));
    const now = at(11.9);
    const view = await attendStackAcresRestaurant(token, now);
    return { token, id, now, ticket: view.restaurant.state!.shift.tickets[0] };
  }

  it("lets the player take a ticket, and scores the presses itself", async () => {
    const { token, now, ticket } = await lunch();
    const taken = await startStackAcresCooking(token, { ticket: ticket.id }, now);
    expect(taken.restaurant.state!.shift.tickets.find((t) => t.id === ticket.id)?.by).toBe(YOU);
    await expect(startStackAcresCooking(token, { ticket: ticket.id }, now)).rejects.toMatchObject({ status: 409 });
    await expect(finishStackAcresCooking(token, { ticket: ticket.id, presses: [] }, now)).rejects.toMatchObject({ status: 409 });
    const done = await finishStackAcresCooking(token, { ticket: ticket.id, presses: [] }, new Date(now.getTime() + 4_000));
    expect(done.cooked).toEqual({ score: 0 });
    expect(done.restaurant.state!.shift.tickets.find((t) => t.id === ticket.id)).toMatchObject({ step: "cook", by: null });
  });

  it("rejects a late station tap if that ticket has already moved on", async () => {
    const { token, now, ticket } = await lunch();
    const prep = { ticket: ticket.id, step: "prep" as const };
    await startStackAcresCooking(token, prep, now);
    const later = new Date(now.getTime() + 4100);
    await finishStackAcresCooking(token, { ...prep, presses: [] }, later);
    await expect(startStackAcresCooking(token, prep, later)).rejects.toMatchObject({ status: 409 });
    const current = (await readStackAcres(token, later)).restaurant.state!;
    expect(current.shift.tickets[0]).toMatchObject({ step: "cook", by: null });
  });

  it("keeps a delayed hand-in from scoring the retry of the same ticket", async () => {
    const { token, now, ticket } = await lunch();
    const order = { ticket: ticket.id };
    const first = (await startStackAcresCooking(token, order, now)).restaurant.state!;
    const stale = cookSeed(first.seed, first.shift.tickets[0]);
    const later = (ms: number) => new Date(now.getTime() + ms);
    await dropStackAcresCooking(token, later(100));
    const second = (await startStackAcresCooking(token, order, later(200))).restaurant.state!;
    const current = cookSeed(second.seed, second.shift.tickets[0]);
    await expect(dropStackAcresCooking(token, later(300), "restaurant", { ...order, round: stale })).rejects.toMatchObject({ status: 409 });
    const inputs = { ...order, presses: [700] };
    await expect(finishStackAcresCooking(token, { ...inputs, round: stale }, later(4300))).rejects.toMatchObject({ status: 409 });
    const done = await finishStackAcresCooking(token, { ...inputs, round: current }, later(4400));
    expect(done.restaurant.state!.shift.tickets[0].step).toBe("cook");
  });

  it("puts a ticket straight back when the player walks away, or when they never come back", async () => {
    const { token, now, ticket } = await lunch();
    await startStackAcresCooking(token, { ticket: ticket.id }, now);
    const dropped = await dropStackAcresCooking(token, now);
    expect(dropped.restaurant.state!.shift.tickets.find((t) => t.id === ticket.id)).toMatchObject({ step: "prep", by: null });
    await startStackAcresCooking(token, { ticket: ticket.id }, now);
    const gone = new Date(now.getTime() + SERVICE.lockMs + 10);
    const later = (await readStackAcres(token, gone)).restaurant.state!.shift.tickets.find((t) => t.id === ticket.id);
    expect(later?.by ?? null).toBeNull();
    await expect(finishStackAcresCooking(token, { ticket: ticket.id, presses: [] }, gone)).rejects.toMatchObject({ status: 409 });
  });

  async function carryLunch() {
    const { token, now, ticket } = await lunch();
    const later = (ms: number) => new Date(now.getTime() + ms);
    const order = { ticket: ticket.id };
    for (const [start, end] of [[0, 4_000], [4_000, 11_000], [11_000, 14_000]]) {
      await startStackAcresCooking(token, order, later(start));
      await finishStackAcresCooking(token, { ...order, presses: [] }, later(end));
    }
    await pickUpStackAcresRestaurantPlate(token, order, later(14_000));
    return { token, ticket, order, later };
  }

  it("carries a plate across reads and serves only its guest once", async () => {
    const { token, ticket, order, later } = await carryLunch();
    const carrying = await readStackAcres(token, later(15_000));
    expect(carrying.restaurant.state?.shift.tickets.find((t) => t.id === ticket.id)).toMatchObject({ step: "serve", by: YOU });
    await expect(serveStackAcresRestaurantPlate(token, { ...order, seat: "another-seat" }, later(15_000))).rejects.toMatchObject({ status: 409 });
    await expect(finishStackAcresCooking(token, { ...order, presses: [] }, later(15_000))).rejects.toMatchObject({ status: 409 });
    const delivery = { ...order, seat: ticket.seat };
    const attempts = await Promise.allSettled([
      serveStackAcresRestaurantPlate(token, delivery, later(16_000)),
      serveStackAcresRestaurantPlate(token, delivery, later(16_000)),
    ]);
    expect(attempts.map((attempt) => attempt.status).sort()).toEqual(["fulfilled", "rejected"]);
    const closed = await readStackAcres(token, later(16_000 + SERVICE.ms.eat));
    expect(closed.restaurant.state?.shift.served).toBe(1);
    expect(closed.restaurant.state?.till.takings).toBeGreaterThan(0);
  });

  it("returns an abandoned plate to service when the carrying claim expires", async () => {
    const { token, ticket, order, later } = await carryLunch();
    const expired = later(14_000 + SERVICE.carryMs + 1);
    await expect(serveStackAcresRestaurantPlate(token, { ...order, seat: ticket.seat }, expired)).rejects.toMatchObject({ status: 409 });
    const served = later(14_000 + SERVICE.carryMs + SERVICE.ms.serve * SERVICE.selfServe + SERVICE.ms.eat + 1);
    const view = await readStackAcres(token, served);
    expect(view.restaurant.state?.shift.served).toBe(1);
  });

  it("reads never write, and the till pays once for what it held", async () => {
    const { token, id } = await owner();
    const [cook] = (await readStackAcres(token, at(8))).restaurant.applicants;
    await hireStackAcresRestaurantWorker(token, { name: cook, role: "cook" }, at(8));
    await adjustStackAcresInventory(id, "cake", 0);
    await adjustStackAcresInventory(id, "flour", 200);
    for (const shift of ["lunch", "dinner"] as const) await setStackAcresRestaurantMenu(token, { shift, dishes: ["bread"] }, at(8));
    await stockStackAcresRestaurant(token, { item: "flour", quantity: 200, from: "pack" }, at(8));
    const saved = await readRestaurant(id);
    const evening = (await readStackAcres(token, at(23))).restaurant.state!;
    expect(await readRestaurant(id)).toEqual(saved);
    expect(evening.shift.served).toBeGreaterThan(0);

    const before = await balance(token);
    const paid = await collectStackAcresRestaurantTill(token, at(23));
    expect(paid.restaurantPaid).toBe(Math.floor(evening.till.takings - evening.till.wages));
    expect(paid.restaurantPaid).toBeGreaterThan(0);
    expect(await balance(token)).toBe(before + paid.restaurantPaid!);
    await expect(collectStackAcresRestaurantTill(token, at(23))).rejects.toMatchObject({ status: 409 });
    expect(await balance(token)).toBe(before + paid.restaurantPaid!);
  });

  it("still pays after the farm is started over in slot 1", async () => {
    const token = randomUUID();
    const { id } = await ensureProfile(token);
    await creditGoldByProfile(id, 1_000_000);

    // Slot 1 keeps the profile id and the till's version restarts, so only the generation tells the two farms apart.
    const playOneNight = async () => {
      __resetStackAcresForTest();
      __resetStackAcresRestaurantForTest();
      const generation = randomUUID();
      heldMemory("SaveSlots", () => new Map<string, unknown>()).set(`${id}:1`, { generation, farmProfileId: id, name: null, lastPlayedAt: null });
      return withStackAcresSaveSlot({ slot: 1, generation }, async () => {
        await workStackAcresKitchen(token, at(8), "restaurant", "shop");
        await buyStackAcresRestaurant(token, at(8));
        const [cook] = (await readStackAcres(token, at(8))).restaurant.applicants;
        await hireStackAcresRestaurantWorker(token, { name: cook, role: "cook" }, at(8));
        await adjustStackAcresInventory(id, "flour", 200);
        for (const shift of ["lunch", "dinner"] as const) await setStackAcresRestaurantMenu(token, { shift, dishes: ["bread"] }, at(8));
        await stockStackAcresRestaurant(token, { item: "flour", quantity: 200, from: "pack" }, at(8));
        const before = await balance(token);
        const { restaurantPaid } = await collectStackAcresRestaurantTill(token, at(23));
        return { paid: restaurantPaid!, received: (await balance(token)) - before };
      });
    };

    const first = await playOneNight();
    const second = await playOneNight();
    expect(first.received).toBe(first.paid);
    expect(second.paid).toBeGreaterThan(0);
    expect(second.received).toBe(second.paid);
  });

  it("writes only over the version it read", async () => {
    const { id } = await owner();
    const { version, ...state } = (await readRestaurant(id))!;
    expect(await writeRestaurant(id, version, state)).toBe(true);
    expect(await writeRestaurant(id, version, state)).toBe(false);
  });
});

describe("bakery case receipts", () => {
  const bread = { dish: "bread", mix: 0 } as const;

  async function bakery() {
    const token = randomUUID();
    const { id } = await ensureProfile(token);
    const state = newRestaurant(id, at(5).getTime(), "bakery");
    state.fridge.flour = 4;
    state.shift.recipes = [bread];
    await createRestaurant(id, state);
    return { token, id };
  }

  it("uses one flour, survives repeat reads and pays the same pickup only once across retries", async () => {
    const { token, id } = await bakery();
    const key = randomUUID();
    const stock = () => runStackAcresAction(token, key, "restaurant-display", () => stockStackAcresDisplay(token, bread, at(5)), at(5));
    await stock();
    await stock();
    expect(await readRestaurant(id, "bakery")).toMatchObject({ fridge: { flour: 3 }, shift: { display: [bread] } });
    const reload = async () => (await readStackAcres(token, at(11))).bakery.state!;
    const after = await reload();
    expect(after).toMatchObject({
      fridge: { flour: 3 }, till: { takings: 33, wages: 0 },
      shift: { display: [], served: 1, caseSales: { count: 1, takings: 33 } },
    });
    expect(await reload()).toEqual(after);
    await attendStackAcresRestaurant(token, at(11), "bakery");
    expect((await readRestaurant(id, "bakery"))?.shift.caseSales).toEqual(after.shift.caseSales);
    const before = await balance(token);
    const collectKey = randomUUID();
    const collect = () => runStackAcresAction(token, collectKey, "restaurant-collect", () => collectStackAcresRestaurantTill(token, at(11), "bakery"), at(11));
    expect((await collect()).restaurantPaid).toBe(33);
    await collect();
    expect(await balance(token)).toBe(before + 33);
    expect(await reload()).toMatchObject({
      fridge: { flour: 3 }, till: { takings: 0, wages: 0 },
      shift: { served: 0, caseSales: { count: 0, takings: 0 } },
    });
  });

  it("holds prepared bread off both menus and refuses a stale stock request until it is relisted", async () => {
    const { token } = await bakery();
    await stockStackAcresDisplay(token, bread, at(5));
    for (const shift of ["lunch", "dinner"] as const) {
      await setStackAcresRestaurantMenu(token, { shift, dishes: ["cake"] }, at(5), "bakery");
    }
    await expect(stockStackAcresDisplay(token, bread, at(5))).rejects.toThrow(/menu/);
    const held = (await readStackAcres(token, at(11))).bakery.state!;
    expect(held).toMatchObject({ fridge: { flour: 3 }, shift: { display: [bread] }, till: { takings: 0 } });
    await setStackAcresRestaurantMenu(token, { shift: "dinner", dishes: ["bread"] }, at(11), "bakery");
    const sold = (await readStackAcres(token, at(17))).bakery.state!;
    expect(sold.shift.caseSales).toEqual({ count: 1, takings: 33 });
    expect(sold.fridge.flour).toBe(3);
  });
});

async function acceptJob(token: string, now: Date, venue: "bakery" | "restaurant" = "restaurant") {
  await workStackAcresKitchen(token, now, venue, "job");
  return workStackAcresKitchen(token, now, venue, "accept");
}

describe("working before purchase", () => {
  it.each(["restaurant", "bakery"] as const)("requires a conversation at the %s before buying or taking paid orders", async venue => {
    const token = randomUUID();
    const { id } = await ensureProfile(token);
    await creditGoldByProfile(id, 100_000);
    const before = await balance(token);
    await expect(workStackAcresKitchen(token, at(8), venue)).rejects.toThrow(/Marlowe/);
    await expect(workStackAcresKitchen(token, at(8), venue, "accept")).rejects.toThrow(/Marlowe/);
    await expect(buyStackAcresRestaurant(token, at(8), venue)).rejects.toThrow(/Marlowe/);
    expect(await readRestaurant(id, venue)).toBeNull();
    expect(await balance(token)).toBe(before);
    await workStackAcresKitchen(token, at(8), venue, "shop");
    await expect(workStackAcresKitchen(token, at(8), venue, "accept")).rejects.toThrow(/Marlowe/);
    const visit = await workStackAcresKitchen(token, at(8), venue, "job");
    expect(visit[venue]).toMatchObject({ owned: false, state: { shift: { employee: { orders: 0 }, tickets: [] } } });
    await expect(workStackAcresKitchen(token, at(8), venue)).rejects.toThrow(/Marlowe/);
    const other = venue === "bakery" ? "restaurant" : "bakery";
    await expect(workStackAcresKitchen(token, at(8), other, "accept")).rejects.toThrow(/Marlowe/);
    await expect(buyStackAcresRestaurant(token, at(8), other)).rejects.toThrow(/Marlowe/);
    const hired = await workStackAcresKitchen(token, at(8), venue, "accept");
    expect(hired[venue].state?.shift.tickets).toHaveLength(1);
    await expect(workStackAcresKitchen(token, at(8, 1), venue)).rejects.toThrow(/Marlowe/);
    await expect(buyStackAcresRestaurant(token, at(8, 1), venue)).rejects.toThrow(/Marlowe/);
  });

  it("pays once per seat across two full menus, concurrent deliveries and daily resets", async () => {
    const token = randomUUID();
    const dishes = new Set<string>();
    let wages = 0;
    for (const day of [0, 1]) {
      const start = at(8, day).getTime();
      for (let index = 0; index < MAX_PAID_ORDERS; index++) {
        const later = (ms: number) => new Date(start + index * 16_000 + ms);
        const opened = (await (index ? workStackAcresKitchen : acceptJob)(token, later(0))).restaurant.state!;
        const [active, previous] = opened.shift.tickets;
        expect(opened.shift.employee?.orders).toBe(index + 1);
        if (index) {
          expect(previous.step).toBe("eat");
          expect(previous.seat).not.toBe(active.seat);
        }
        dishes.add(active.dish);
        const ticket = active.id;
        for (const [step, from, until] of [["prep", 0, 4100], ["cook", 4100, 11200], ["plate", 11200, 14500]] as const) {
          const claimed = (await startStackAcresCooking(token, { ticket, step }, later(from))).restaurant.state!;
          const round = cookSeed(claimed.seed, claimed.shift.tickets[0]);
          const presses = step === "plate" ? [0, 1, 2, 3, 460] : [700];
          await finishStackAcresCooking(token, { ticket, round, presses }, later(until));
        }
        const picked = await pickUpStackAcresRestaurantPlate(token, { ticket }, later(14600));
        wages += orderWage(picked.restaurant.state!.shift.tickets[0]);
        const deliver = () => serveStackAcresRestaurantPlate(token, { ticket, seat: active.seat }, later(15000));
        const results = await Promise.allSettled([deliver(), deliver()]);
        expect(results.filter(r => r.status === "fulfilled")).toHaveLength(1);
        const saved = (await readStackAcres(token, later(15100))).restaurant.state!;
        expect(saved.till.takings).toBe(wages);
        expect(saved.shift.served).toBe(day * MAX_PAID_ORDERS + index + 1);
        expect(saved.shift.chef?.last.id).toBe(ticket);
      }
      await expect(workStackAcresKitchen(token, new Date(start + MAX_PAID_ORDERS * 16_000))).rejects.toThrow(/next farm day/);
    }
    expect(dishes).toEqual(new Set(DISH_IDS));
    const receipt = await collectStackAcresRestaurantTill(token, at(12, 1));
    expect(receipt.restaurantPaid).toBe(wages);
    expect(Object.keys(receipt.restaurant.state!.shift.chef!.best)).toHaveLength(DISH_IDS.length);
  });

  it.each(["restaurant", "bakery"] as const)("pays only for personal delivery at the %s and preserves wages until collected", async (venue) => {
    const token = randomUUID();
    const { id } = await ensureProfile(token);
    await creditGoldByProfile(id, 100_000);
    const now = at(8);
    const later = (ms: number) => new Date(now.getTime() + ms);
    const before = await balance(token);
    const shift = (await acceptJob(token, now, venue))[venue].state!.shift;
    const [{ id: ticket, seat }] = shift.tickets;
    expect((await workStackAcresKitchen(token, later(100), venue))[venue].state!.shift.tickets).toEqual(shift.tickets);
    await expect(stockStackAcresRestaurant(token, { item: "flour", quantity: 1, from: "market" }, now, venue)).rejects.toMatchObject({ status: 404 });
    await startStackAcresCooking(token, { ticket }, later(200), venue);
    const idle = await finishStackAcresCooking(token, { ticket, presses: [] }, later(4200), venue);
    expect(idle[venue].state!.shift.tickets[0]).toMatchObject({ by: null, step: "prep" });
    const order = bakeryOrder(idle[venue].state!.seed, shift.tickets[0]);
    const { mix, turn, pull, finish, marks } = order;
    const stages = [[mix, pourTime(order)], [turn, pull], [finish, ...marks.flatMap(m => [m.x, m.y])]];
    for (const [index, [start, end]] of [[5000, 9000], [9000, 17000], [17000, 19500]].entries()) {
      await startStackAcresCooking(token, { ticket }, later(start), venue);
      if (venue === "bakery" && !index) {
        await expect(finishStackAcresCooking(token, { ticket, presses: [0, 1, 2, 3] }, later(end), venue)).rejects.toMatchObject({ status: 400 });
      }
      if (venue === "restaurant" && index === 2) {
        // 2.5 seconds cannot contain the reveal followed by a 2-second finishing move.
        await expect(finishStackAcresCooking(token, { ticket, presses: [0, 1, 2, 3, 2000] }, later(end), venue)).rejects.toMatchObject({ status: 409 });
      }
      const presses = venue === "bakery" ? stages[index] : [0, 1, 2, 3];
      await finishStackAcresCooking(token, { ticket, presses }, later(end), venue);
    }
    await pickUpStackAcresRestaurantPlate(token, { ticket }, later(20000), venue);
    const paid = await serveStackAcresRestaurantPlate(token, { ticket, seat }, later(21000), venue);
    const wage = paid[venue].state!.till.takings;
    expect(wage).toBeGreaterThanOrEqual(35);
    expect(wage).toBeLessThanOrEqual(60);
    if (venue === "bakery") {
      expect(wage).toBe(60);
      expect(paid.bakery.state!.shift.regulars).toEqual([{ guest: order.guest, dish: "bread", mix, visits: 1 }]);
      expect(paid.bakery.state!.shift.tickets[0].bake).toEqual({ mix, pour: pourTime(order), turn, pull, finish, marks });
      await expect(stockStackAcresDisplay(token, { dish: "bread", mix }, later(21000))).rejects.toMatchObject({ status: 404 });
    }
    await expect(serveStackAcresRestaurantPlate(token, { ticket, seat }, later(21000), venue)).rejects.toMatchObject({ status: 409 });
    await expect(buyStackAcresRestaurant(token, later(22000), venue)).rejects.toMatchObject({ status: 409 });
    if (venue === "restaurant") {
      const next = (await workStackAcresKitchen(token, later(22500), venue)).restaurant.state!;
      const [active, eating] = next.shift.tickets;
      expect(active.step).toBe("prep");
      expect(active.seat).not.toBe(eating.seat);
      expect(eating).toMatchObject({ id: ticket, step: "eat" });
      expect(next.shift.chef?.best).toHaveProperty(eating.dish);
      expect(next.till.takings).toBe(wage);
      expect((await workStackAcresKitchen(token, later(22600), venue)).restaurant.state!.shift.employee?.orders).toBe(2);
    } else expect(paid.bakery.state!.shift.chef).toBeUndefined();
    await collectStackAcresRestaurantTill(token, later(23000), venue);
    await expect(collectStackAcresRestaurantTill(token, later(24000), venue)).rejects.toMatchObject({ status: 409 });
    expect(await balance(token)).toBe(before + wage);
    const bought = (await buyStackAcresRestaurant(token, later(25000), venue))[venue];
    expect(bought.owned).toBe(true);
    if (venue === "restaurant") {
      expect(bought.state?.shift.regulars).toBeUndefined();
      expect(bought.state?.shift.chef).toEqual(paid.restaurant.state!.shift.chef);
    }
    if (venue === "bakery") {
      expect(bought.state?.shift.regulars).toEqual([{ guest: order.guest, dish: "bread", mix, visits: 1 }]);
      expect(bought.state?.shift.recipes).toMatchObject([{ dish: "bread", mix, bakes: 1 }]);
      await expect(stockStackAcresDisplay(token, { dish: "bread", mix }, later(25000))).rejects.toThrow(/fridge/);
      await stockStackAcresRestaurant(token, { item: "flour", quantity: 5, from: "market" }, later(25000), venue);
      await expect(stockStackAcresDisplay(token, { dish: "bread", mix: (mix + 1) % 3 }, later(25000))).rejects.toThrow(/recipe/);
      for (let i = 0; i < 3; i++) await stockStackAcresDisplay(token, { dish: "bread", mix }, later(25000));
      await expect(stockStackAcresDisplay(token, { dish: "bread", mix }, later(25000))).rejects.toThrow(/full/);
      expect((await readRestaurant(id, venue))?.fridge.flour).toBe(2);
    }
    await expect(workStackAcresKitchen(token, later(26000), venue)).rejects.toMatchObject({ status: 409 });
  });

  it("remembers a returning guest across farm days, including the mix the baker actually used", async () => {
    const token = randomUUID();
    const { id } = await ensureProfile(token);
    let guest = "";
    for (const day of [0, 1]) {
      const start = at(8, day);
      const later = (ms: number) => new Date(start.getTime() + ms);
      const state = (await acceptJob(token, start, "bakery")).bakery.state!;
      const [first] = state.shift.tickets;
      if (day === 0) guest = first.guest;
      else {
        expect(first.guest).toBe(guest);
        expect(state.shift.regulars).toEqual([{ guest, dish: "bread", mix: 0, visits: 1 }]);
      }
      const { id: ticket, seat } = first;
      const target = bakeryOrder(state.seed, first);
      const stages = [
        [day, pourTime(target)],
        [target.turn, target.pull],
        [target.finish, ...target.marks.flatMap(m => [m.x, m.y])],
      ];
      for (const [i, presses] of stages.entries()) {
        await startStackAcresCooking(token, { ticket }, later(9000 * i), "bakery");
        await finishStackAcresCooking(token, { ticket, presses }, later(9000 * (i + 1)), "bakery");
      }
      await pickUpStackAcresRestaurantPlate(token, { ticket }, later(28000), "bakery");
      await expect(serveStackAcresRestaurantPlate(token, { ticket, seat: "wrong" }, later(28500), "bakery")).rejects.toMatchObject({ status: 409 });
      await serveStackAcresRestaurantPlate(token, { ticket, seat }, later(29000), "bakery");
      await collectStackAcresRestaurantTill(token, later(31000), "bakery");
    }
    expect((await readRestaurant(id, "bakery"))?.shift.regulars).toEqual([{ guest, dish: "bread", mix: 1, visits: 2 }]);
  });

  it("previews the next guest without reserving a ticket or starting a second timer", async () => {
    const token = randomUUID();
    const { id } = await ensureProfile(token);
    const initial = (await acceptJob(token, at(7), "bakery")).bakery.state!;
    const offer = nextPaidOrder(initial, at(7).getTime())!;
    expect(offer).toMatchObject({ index: 1, dish: "biscuits" });
    expect(initial.shift.employee?.orders).toBe(1);
    const same = (await workStackAcresKitchen(token, at(8), "bakery")).bakery.state!;
    expect(same.shift.tickets).toEqual(initial.shift.tickets);
    const second = (await workStackAcresKitchen(token, at(13), "bakery")).bakery.state!;
    expect(second.shift.tickets[0]).toMatchObject({ id: offer.id, guest: offer.guest, dish: offer.dish });
    expect(second.shift.regulars).toBeUndefined();
    expect(second.shift.employee?.orders).toBe(2);
    const saved = (await readRestaurant(id, "bakery"))!;
    expect(saved.till.takings).toBe(0);
  });

  it("returns a timed-out job unpaid, enforces the daily cap and starts fresh the next day", async () => {
    const token = randomUUID();
    const { id } = await ensureProfile(token);
    const before = await balance(token);
    const now = at(7);
    await acceptJob(token, now, "bakery");
    const old = (await readRestaurant(id, "bakery"))!;
    const next = { ...old, shift: { ...old.shift, employee: { ...old.shift.employee!, orders: 6 } } };
    expect(await writeRestaurant(id, old.version, next)).toBe(true);
    expect(nextPaidOrder(next, at(13).getTime())).toBeNull();
    expect(nextPaidOrder(next, at(7, 1).getTime())).toMatchObject({ index: 0, dish: "bread" });
    await expect(workStackAcresKitchen(token, at(13), "bakery")).rejects.toThrow(/next farm day/);
    const fresh = await acceptJob(token, at(7, 1), "bakery");
    expect(fresh.bakery.state?.shift.employee?.orders).toBe(1);
    expect(fresh.bakery.state?.till.takings).toBe(0);
    expect(await balance(token)).toBe(before);
  });

  it("keeps stock separate and refunds a competing hire at the other venue", async () => {
    const { token, id } = await owner();
    const now = at(5, 1);
    await workStackAcresKitchen(token, now, "bakery", "shop");
    const view = await buyStackAcresRestaurant(token, now, "bakery");
    const [name] = view.bakery.applicants;
    const before = await balance(token);
    const hires = await Promise.allSettled((["restaurant", "bakery"] as const).map((venue) =>
      hireStackAcresRestaurantWorker(token, { name, role: "cook" }, now, venue)));
    expect(hires.map((hire) => hire.status).sort()).toEqual(["fulfilled", "rejected"]);
    expect(await balance(token)).toBe(before - hiringFee(storePerson(name)!));
    await adjustStackAcresInventory(id, "flour", 3);
    const stocked = await stockStackAcresRestaurant(token, { item: "flour", quantity: 3, from: "pack" }, now, "bakery");
    expect(stocked.bakery.state!.fridge.flour).toBe(3);
    expect(stocked.restaurant.state!.fridge.flour).toBeUndefined();
    await expect(setStackAcresRestaurantMenu(token, { shift: "lunch", dishes: ["stew"] }, now, "bakery")).rejects.toThrow();
  });
});

describe("a paid shift", () => {
  it("is always worked in the house's current room", async () => {
    const token = randomUUID();
    const { id } = await ensureProfile(token);
    await acceptJob(token, at(12));
    const { version, ...saved } = (await readRestaurant(id))!;
    const moved = saved.layout.map((piece) => (piece.kind === "stove" ? { ...piece, tx: 17 } : piece));
    await writeRestaurant(id, version, { ...saved, layout: moved, shift: { ...saved.shift, tickets: [] } });
    await workStackAcresKitchen(token, at(13));
    expect((await readRestaurant(id))!.layout).toEqual(newRestaurant(id, 0).layout);
  });
});
