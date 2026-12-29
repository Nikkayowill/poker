import { describe, expect, it } from "vitest";
import { STACKACRES_DAY_MS as DAY, STACKACRES_HOUR_MS as HOUR } from "@/lib/stackacres/clock";
import { newRestaurant, settleRestaurant } from "@/lib/stackacres/restaurant";
import { RESTAURANT_ROOM, cellKey, piecesNamed, restaurantBlocked, restaurantLayoutProblem, restaurantPlan, roomFor, withPiece } from "@/lib/stackacres/restaurant-layout";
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

  it("admits simultaneous arrivals single file and routes staff around diners", () => {
    const room = floor();
    room.sync(state.shift);
    const tickets = plan.seats.map((seat, i) => ({
      id: seat.id, guest: "mabel", seat: seat.id, step: "serve" as const, dish: "salad" as const,
      by: i === 0 ? "rosa" : null, orderedAt: 0, from: 0, until: null, scores: {},
    }));
    let carried = false;
    let delivered = false;
    for (let i = 0; i < 160; i++) {
      room.sync({ ...state.shift, tickets });
      if (!i) expect(room.view().customers).toHaveLength(1);
      room.step(50);
      const { workers, customers } = room.view();
      const tiles = [...workers, ...customers].map(person => cellKey(person.tile));
      expect(new Set(tiles).size).toBe(tiles.length);
      carried ||= workers[2].doing === "carry";
      delivered ||= workers[2].doing === "give" && cellKey(workers[2].tile) === cellKey(plan.seats[0].serveFrom);
    }
    expect(carried && delivered).toBe(true);
    expect(room.view().customers.filter(c => c.doing === "sit")).toHaveLength(plan.seats.length);
  });

  it("never jumps from the door to an unreachable chair", () => {
    const room = new RestaurantFloor(plan, [], open, () => null);
    room.sync(state.shift);
    room.sync({ ...state.shift, tickets: [{
      id: "lost", guest: "ada", seat: plan.seats[0].id, step: "prep", dish: "salad",
      by: null, orderedAt: 0, from: 0, until: null, scores: {},
    }] });
    for (let i = 0; i < 40; i++) room.step(50);
    expect(room.view().customers[0]).toMatchObject({ tile: plan.door, doing: "idle" });
  });

  it("empties a crowded dining room with narrow aisles and two servers on duty", () => {
    const layout = [...state.layout];
    for (const ty of [11, 13, 15]) for (const tx of [7, 13]) {
      const id = `${tx}-${ty}`;
      layout.push(
        { id, kind: "table-wood", tx, ty },
        { id: id + "L", kind: "chair-oak", tx: tx - 1, ty },
        { id: id + "R", kind: "chair-oak", tx: tx + 2, ty },
      );
    }
    expect(restaurantLayoutProblem(layout)).toBeNull();
    const busyPlan = restaurantPlan(layout);
    const grid = { ...RESTAURANT_ROOM, blocked: restaurantBlocked(layout) };
    const crew = [...state.staff, { name: "dale", role: "server" as const }];
    const room = new RestaurantFloor(busyPlan, crew, t => open(t) && !grid.blocked.has(cellKey(t)), gridRouter(grid));
    room.sync(state.shift);
    const tickets = busyPlan.seats.map((seat, i) => ({
      id: seat.id, guest: "ada", seat: seat.id, step: "serve" as const, dish: "salad" as const,
      by: ["rosa", "dale"][i] ?? null, orderedAt: 0, from: 0, until: null, scores: {},
    }));
    const deliveries = new Set<string>();
    for (let i = 0; i < 800; i++) {
      if (i % 4 === 0) room.sync(i < 400 ? { ...state.shift, tickets } : state.shift);
      room.step(50);
      const { customers, workers } = room.view();
      for (const worker of workers) if (worker.doing === "give") deliveries.add(worker.id);
      const tiles = [...workers, ...customers].map(person => cellKey(person.tile));
      expect(new Set(tiles).size).toBe(tiles.length);
      if (i === 399) expect(customers.filter(c => c.doing === "sit")).toHaveLength(16);
    }
    expect(deliveries.size).toBe(2);
    expect(room.view().customers).toEqual([]);
  });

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
      const people = [...workers, ...customers];
      expect(new Set(people.map(person => cellKey(person.tile))).size).toBe(people.length);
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
});

describe("bakery pickup", () => {
  const state = newRestaurant("baker", at(5), "bakery");
  const room = roomFor("bakery");
  const plan = restaurantPlan(state.layout, "bakery");
  const blocked = restaurantBlocked(state.layout, "bakery");

  it("fits a small shop, with a clear doorway and both sides of the pickup counter protected", () => {
    // The void between wings is inside the image bounds but outside the shop.
    const floorArea = (spec: ReturnType<typeof roomFor>) => spec.width * spec.height - spec.blocked.length;
    expect(floorArea(room)).toBeLessThan(floorArea(roomFor("restaurant")) / 2);
    expect(room.spawn.x).toBe(room.door.tx * room.tile);
    expect(room.exits[0].y).toBe((room.door.ty + 1) * room.tile);
    expect(restaurantLayoutProblem(state.layout, [], "bakery")).toBeNull();
    expect(plan.seats.filter((s) => !s.pickup)).toHaveLength(2);
    const pickup = plan.seats.filter((s) => s.pickup);
    expect(pickup).toHaveLength(2);
    const put = (tx: number, ty: number) => restaurantLayoutProblem(withPiece(state.layout, { id: "extra", kind: "lamp", tx, ty }), [], "bakery");
    expect(put(24, 8)).toBe("edge");
    expect(put(room.door.tx, room.door.ty)).toBe("door");
    expect(put(plan.host!.at.tx, plan.host!.at.ty + 1)).toBe("path");
    for (const spot of pickup) {
      expect(blocked.has(cellKey(spot.plate))).toBe(true);
      for (const cell of [spot.at, spot.serveFrom]) expect(put(cell.tx, cell.ty)).toBe("path");
    }
  });

  it("shows stocked bakes on the pickup counter until sold", () => {
    const floor = new RestaurantFloor(plan, [], t => !blocked.has(cellKey(t)), gridRouter({ ...room, blocked }));
    floor.sync({ ...state.shift, display: [{ dish: "bread", mix: 0 }, { dish: "cake", mix: 2 }] });
    expect(floor.laid().map(p => p.at)).toEqual(plan.seats.filter(s => s.pickup).map(s => s.plate));
    floor.sync(state.shift);
    expect(floor.laid()).toEqual([]);
  });

  it("walks most breakfast guests to pickup and lets them leave without a chair or dishes to clear", () => {
    const staff = [{ name: "june", role: "host" as const }, { name: "omar", role: "cook" as const }, { name: "rosa", role: "server" as const }];
    const start = { ...state, staff, fridge: Object.fromEntries(INGREDIENTS.map((item) => [item, 500])), shift: { ...state.shift, presentUntil: at(12) } };
    const floor = new RestaurantFloor(plan, staff, (t) => !blocked.has(cellKey(t)) && t.tx >= 0 && t.ty >= 0 && t.tx < room.width && t.ty < room.height, gridRouter({ ...room, blocked }));
    const pickedUp = new Set<string>();
    const sat = new Set<string>();
    let current = start;
    for (let t = at(6); t < at(11); t += 100) {
      current = settleRestaurant(current, t);
      floor.sync(current.shift);
      floor.step(100);
      for (const guest of floor.view().customers) {
        if (guest.doing === "sit") sat.add(guest.id);
        if (guest.doing === "idle" && guest.facing === "up" && plan.seats.some((s) => s.pickup && cellKey(s.at) === cellKey(guest.tile))) pickedUp.add(guest.id);
      }
      for (const ticket of current.shift.tickets) {
        if (ticket.step === "clear") expect(pickedUp.has(ticket.id)).toBe(false);
      }
    }
    expect(pickedUp.size).toBeGreaterThan(sat.size);
    expect(sat.size).toBeGreaterThan(0);
    expect(current.shift.served).toBe(pickedUp.size + sat.size);
    expect(floor.view().customers).toEqual([]);
  });
});


describe("bakery destinations", () => {
  const state = newRestaurant("routes", at(5), "bakery");
  const spec = roomFor("bakery");
  const plan = restaurantPlan(state.layout, "bakery");
  const blocked = restaurantBlocked(state.layout, "bakery");
  const open = (tile: { tx: number; ty: number }) => tile.tx >= 0 && tile.ty >= 0 && tile.tx < spec.width && tile.ty < spec.height && !blocked.has(cellKey(tile));
  const route = gridRouter({ ...spec, blocked });
  const seat = plan.seats.find(s => !s.pickup)!;
  const ticket = { id: "route-guest", guest: "rhea", dish: "cake" as const, seat: seat.id,
    step: "prep" as const, by: null, from: 0, orderedAt: 0, until: null, scores: {} };

  it("does not sit or skip the order counter when routing fails, then recovers and leaves through the door", () => {
    let reachable = false;
    const floor = new RestaurantFloor(plan, [], open, (from, to, avoid) => reachable ? route(from, to, avoid) : null);
    floor.sync({ ...state.shift, tickets: [ticket] });
    for (let i = 0; i < 50; i++) floor.step(100);
    expect(floor.view().customers[0]).toMatchObject({ tile: plan.door, doing: "idle" });
    reachable = true;
    const visited = new Set<string>();
    for (let i = 0; i < 300; i++) {
      floor.step(100);
      const guest = floor.view().customers[0];
      visited.add(cellKey(guest.tile));
      if (guest.doing === "sit") expect(guest.tile).toEqual(seat.at);
    }
    expect(visited.has(cellKey({ tx: plan.host!.at.tx, ty: plan.host!.at.ty + 1 }))).toBe(true);
    expect(floor.view().customers[0]).toMatchObject({ tile: seat.at, doing: "sit" });
    floor.sync({ ...state.shift, tickets: [] });
    for (let i = 0; i < 300; i++) floor.step(100);
    expect(floor.view().customers).toEqual([]);
  });

  it("finishes a counter handoff even when the server advances the ticket during the walk", () => {
    const pickup = plan.seats.find(s => s.pickup)!;
    const floor = new RestaurantFloor(plan, [{ name: "rosa", role: "server" }], open, route);
    floor.sync({ ...state.shift, tickets: [{ ...ticket, seat: pickup.id, step: "serve", by: "rosa" }] });
    floor.step(100);
    floor.sync({ ...state.shift, tickets: [] });
    let handedOver = false;
    for (let i = 0; i < 200; i++) {
      floor.step(100);
      const worker = floor.view().workers[0];
      if (worker.doing === "give") {
        expect(worker.tile).toEqual(pickup.serveFrom);
        handedOver = true;
      }
      expect(open(worker.tile)).toBe(true);
    }
    expect(handedOver).toBe(true);
  });

  it("only acts at a workstation after reaching its actual use tile", () => {
    const floor = new RestaurantFloor(plan, [{ name: "omar", role: "cook" }], open, route);
    floor.sync({ ...state.shift, tickets: [{ ...ticket, by: "omar" }] });
    const destination = plan.prep[0].use;
    for (let i = 0; i < 100; i++) {
      floor.step(100);
      const worker = floor.view().workers[0];
      if (worker.doing === "reach") expect(worker.tile).toEqual(destination);
      expect(open(worker.tile)).toBe(true);
    }
    expect(floor.view().workers[0]).toMatchObject({ tile: destination, doing: "reach" });
  });
});
