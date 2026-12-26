import { describe, expect, it } from "vitest";
import { STACKACRES_DAY_MS as DAY, STACKACRES_HOUR_MS as HOUR } from "@/lib/stackacres/clock";
import { newRestaurant, settleRestaurant } from "@/lib/stackacres/restaurant";
import { RESTAURANT_ROOM, cellKey, piecesNamed, restaurantBlocked, restaurantPlan } from "@/lib/stackacres/restaurant-layout";
import { INGREDIENTS } from "@/lib/stackacres/restaurant-menu";
import { RestaurantFloor } from "./restaurant-floor";
import { gridRouter } from "./work-board";

const at = (hour: number) => 1000 * DAY + hour * HOUR;

describe("the restaurant floor", () => {
  const state = {
    ...newRestaurant("p1", at(10)),
    fridge: Object.fromEntries(INGREDIENTS.map((item) => [item, 500])),
    staff: [{ name: "june", role: "host" as const }, { name: "omar", role: "cook" as const }, { name: "rosa", role: "server" as const }],
  };
  state.shift.presentUntil = at(24);
  const plan = restaurantPlan(state.layout);
  const blocked = restaurantBlocked(state.layout);
  const open = (t: { tx: number; ty: number }) => !blocked.has(cellKey(t)) && t.tx >= 0 && t.ty >= 0 && t.tx < RESTAURANT_ROOM.width && t.ty < RESTAURANT_ROOM.height;
  const floor = () => new RestaurantFloor(plan, state.staff, open, gridRouter({ ...RESTAURANT_ROOM, blocked }));

  it("works a whole day: guests sit, eat and leave, and nobody stands in the furniture", () => {
    const room = floor();
    const chairs = new Set(plan.seats.map((seat) => cellKey(seat.at)));
    const sat = new Set<string>();
    const plates = new Set<string>();
    let most = 0;
    for (let t = at(10.9); t < at(23.9); t += 100) {
      room.sync(settleRestaurant(state, t).shift);
      room.step(100);
      const { workers, customers } = room.view();
      expect(workers).toHaveLength(3);
      most = Math.max(most, customers.length);
      const seated = customers.filter((c) => c.doing === "sit");
      expect(new Set(seated.map((c) => cellKey(c.tile))).size).toBe(seated.length);
      for (const guest of seated) sat.add(guest.id);
      for (const person of [...workers, ...customers]) expect(open(person.tile) || chairs.has(cellKey(person.tile)), `${person.id} at ${cellKey(person.tile)}`).toBe(true);
      for (const piece of room.laid()) plates.add(piece.piece);
    }
    expect(sat.size).toBeGreaterThan(8);
    expect(most).toBeLessThan(15);
    expect(room.view().customers).toEqual([]);
    expect([...plates]).toEqual(expect.arrayContaining(["stove-on", "plate-empty"]));
    for (const piece of plates) expect(piecesNamed(piece).length, piece).toBeGreaterThan(0);
  }, 30_000);

  it("finds the guests already in their chairs when the farmer walks in mid-shift", () => {
    const room = floor();
    const { shift } = settleRestaurant(state, at(12));
    room.sync(shift);
    const eating = shift.tickets.filter((ticket) => ticket.step !== "clear").length + shift.waiting.filter((guest) => guest.seat !== null).length;
    expect(eating).toBeGreaterThan(0);
    expect(room.view().customers.filter((c) => c.doing === "sit")).toHaveLength(eating);
  });
});
