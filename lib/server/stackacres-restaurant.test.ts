import { randomUUID } from "crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { STACKACRES_DAY_MS as DAY, STACKACRES_HOUR_MS as HOUR } from "@/lib/stackacres/clock";
import { hiringFee } from "@/lib/stackacres/grocery-crew";
import { RESTAURANT_PRICE } from "@/lib/stackacres/restaurant";
import { RESTAURANT_ITEMS } from "@/lib/stackacres/restaurant-layout";
import { deliveryPrice } from "@/lib/stackacres/restaurant-menu";
import { SERVICE, YOU } from "@/lib/stackacres/restaurant-shift";
import { storePerson } from "@/lib/stackacres-td/store-cast";
import { creditGoldByProfile, ensureProfile } from "./profile-store";
import { withStackAcresSaveSlot } from "./stackacres-save-slot-context";
import { __resetStackAcresForTest } from "./stackacres-store";
import { adjustStackAcresInventory, readStackAcresInventory } from "./stackacres-store";
import { __resetStackAcresRestaurantForTest, readRestaurant, writeRestaurant } from "./stackacres-restaurant-store";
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
  setStackAcresRestaurantMenu,
  serveStackAcresRestaurantPlate,
  startStackAcresCooking,
  stockStackAcresRestaurant,
} from "./stackacres-service";

vi.mock("server-only", () => ({}));

/** Farm clocks in these tests have no offset, so a real time is a farm time. */
const DAY0 = Math.floor(Date.parse("2026-12-20T12:00:00Z") / DAY) * DAY;
const at = (hour: number, day = 0) => new Date(DAY0 + day * DAY + hour * HOUR);

async function owner(gold = 1_000_000) {
  const token = randomUUID();
  const { id } = await ensureProfile(token);
  await creditGoldByProfile(id, gold);
  await buyStackAcresRestaurant(token, at(8));
  return { token, id };
}
const balance = async (token: string) => (await ensureProfile(token)).goldBalance;

beforeEach(() => {
  __resetStackAcresForTest();
  __resetStackAcresRestaurantForTest();
});

describe("owning the restaurant", () => {
  it("sells once, for its price", async () => {
    const token = randomUUID();
    const { id } = await ensureProfile(token);
    await creditGoldByProfile(id, 200_000);
    const before = await balance(token);
    expect((await readStackAcres(token, at(8))).restaurant).toMatchObject({ owned: false, state: null, price: RESTAURANT_PRICE });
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

  it("leaves the menu, fridge and floor alone during a shift", async () => {
    const { token, id } = await owner();
    await adjustStackAcresInventory(id, "flour", 20);
    await setStackAcresRestaurantMenu(token, { shift: "lunch", dishes: ["bread"] }, at(8));
    await stockStackAcresRestaurant(token, { item: "flour", quantity: 10, from: "pack" }, at(8));
    await expect(setStackAcresRestaurantMenu(token, { shift: "lunch", dishes: [] }, at(12))).rejects.toMatchObject({ status: 409 });
    await expect(stockStackAcresRestaurant(token, { item: "flour", quantity: 1, from: "pack" }, at(12))).rejects.toMatchObject({ status: 409 });
    await expect(buyStackAcresRestaurantItem(token, { kind: "palm", tx: 9, ty: 9 }, at(12))).rejects.toMatchObject({ status: 409 });
    expect((await readStackAcresInventory(id)).flour).toBe(10);
  });
});

describe("working a shift", () => {
  /** A stocked restaurant with a ticket waiting at the prep board and nobody hired. */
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
    for (const start of [0, 4_000, 8_000]) {
      await startStackAcresCooking(token, order, later(start));
      await finishStackAcresCooking(token, { ...order, presses: [] }, later(start + 4_000));
    }
    await pickUpStackAcresRestaurantPlate(token, order, later(12_000));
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
    const expired = later(12_000 + SERVICE.carryMs + 1);
    await expect(serveStackAcresRestaurantPlate(token, { ...order, seat: ticket.seat }, expired)).rejects.toMatchObject({ status: 409 });
    const served = later(12_000 + SERVICE.carryMs + SERVICE.ms.serve * SERVICE.selfServe + SERVICE.ms.eat + 1);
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
      globalThis.__riverStackAcresSaveSlots!.set(`${id}:1`, { generation, farmProfileId: id, name: null, lastPlayedAt: null });
      return withStackAcresSaveSlot({ slot: 1, generation }, async () => {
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
