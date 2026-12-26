import { describe, expect, it } from "vitest";
import { STACKACRES_DAY_MS as DAY, STACKACRES_HOUR_MS as HOUR } from "./clock";
import { MAX_PRESSES, SECONDARY, foldSides, turnTimes, COOK_STEPS, chopBeats, chopScore, cookScore, heatScore, heatStep, heatTarget, HEAT, plateOrder, plateScore } from "./restaurant-cooking";
import area from "@/public/stackacres-td/areas/restaurant/area.json";
import bakery from "@/public/stackacres-td/areas/restaurant/bakery.json";
import { MAX_SEATS, RESTAURANT_ITEMS, STARTING_RESTAURANT_LAYOUT, missingToOpen, restaurantBlocked, restaurantLayoutProblem, restaurantPieces, restaurantPlan, RESTAURANT_ITEM_KINDS, withPiece } from "./restaurant-layout";
import { DISH_IDS, INGREDIENTS, deliveryPrice, dishInputs, dishPrice, fridgeTotal, platesLeft, takeIngredients, type Fridge } from "./restaurant-menu";
import { SERVICE, STARTING_SEATS, YOU, guestsFor, plateToPickUp, arrivalsOn, crewPace, pickDish, shiftAt, ticketFor, ticketPay, ticketStatus, wagesPerOpenHour, type RestaurantHire } from "./restaurant-shift";
import { inService, newRestaurant, restaurantStatus, settleRestaurant, type RestaurantState } from "./restaurant";

const D = 1000;
const at = (hour: number, day = D) => day * DAY + hour * HOUR;
const fullFridge = (): Fridge => Object.fromEntries(INGREDIENTS.map((item) => [item, 500]));
const CREW: RestaurantHire[] = [{ name: "june", role: "host" }, { name: "omar", role: "cook" }, { name: "rosa", role: "server" }];

function open(over: Partial<RestaurantState> = {}, from = at(10)): RestaurantState {
  return { ...newRestaurant("p1", from), version: 0, fridge: fullFridge(), staff: CREW, ...over };
}
/** The player stays in the room until `until`. */
const watched = (state: RestaurantState, until: number): RestaurantState => ({ ...state, shift: { ...state.shift, presentUntil: until } });

describe("the menu", () => {
  it("lets the owner run plates for a hired cook and leaves deliveries to a hired server", () => {
    for (const server of [true, false]) {
      const staff = CREW.filter((hire) => server || hire.role !== "server");
      const state = watched(open({ staff }), at(14));
      const first = arrivalsOn(state.seed, D, 4)[0];
      let available = false;
      for (let seconds = 0; seconds < 40; seconds++) {
        const { shift } = settleRestaurant(state, first.at + seconds * 1000);
        if (!shift.tickets.some((ticket) => ticket.step === "serve")) continue;
        available = true;
        expect(Boolean(plateToPickUp(shift.tickets))).toBe(!server);
        break;
      }
      expect(available).toBe(true);
    }
  });

  it("runs a staffed bakery while away during breakfast and tea", () => {
    const state = { ...newRestaurant("p1", at(5), "bakery"), version: 0, fridge: fullFridge(), staff: CREW };
    const morning = settleRestaurant(state, at(10));
    expect(morning.shift.served).toBeGreaterThan(0);
    expect(morning.till.wages).toBeGreaterThan(0);
    expect(morning.fridge.flour).toBeLessThan(state.fridge.flour!);
    expect(settleRestaurant(morning, at(11)).shift.served).toBe(morning.shift.served);
    expect(settleRestaurant(morning, at(16)).shift.served).toBeGreaterThan(morning.shift.served);
  });

  it("charges more than bought ingredients cost only when it isn't cooking plain", () => {
    for (const dish of DISH_IDS) {
      const costs = dishInputs(dish).map(({ item, quantity }) => ({ price: deliveryPrice(item), quantity }));
      if (costs.some((cost) => cost.price === null)) continue;
      const bought = costs.reduce((sum, cost) => sum + cost.price! * cost.quantity, 0);
      expect(bought, dish).toBeGreaterThanOrEqual(dishPrice(dish));
    }
  });

  it("never delivers fish or game", () => {
    for (const item of ["bluegill", "trout", "catfish", "meat", "prime_venison"] as const) expect(deliveryPrice(item)).toBeNull();
  });

  it("takes a plate's ingredients out all together or not at all", () => {
    expect(takeIngredients({ potato: 2, carrot: 2 }, "stew")).toBeNull();
    expect(takeIngredients({ potato: 2, carrot: 3, onion: 1 }, "stew")).toEqual({ carrot: 1 });
  });

  it("won't let a guest order a dish that has run out", () => {
    const fridge: Fridge = { flour: 1 };
    for (const taste of [0, 0.5, 0.99]) expect(pickDish(["stew", "bread"], fridge, taste)).toBe("bread");
    expect(pickDish(["stew"], fridge, 0)).toBeNull();
  });
});

describe("the floor", () => {
  it("comes with enough to open and nothing in the way", () => {
    expect(restaurantLayoutProblem(STARTING_RESTAURANT_LAYOUT)).toBeNull();
    expect(missingToOpen(restaurantPlan(STARTING_RESTAURANT_LAYOUT))).toEqual([]);
    expect(restaurantPlan(STARTING_RESTAURANT_LAYOUT).seats).toHaveLength(4);
  });

  it("won't open without a host stand, a table with a chair, a stove and a pass-through counter", () => {
    for (const role of ["host", "table", "chair", "stove", "pass"]) {
      const without = STARTING_RESTAURANT_LAYOUT.filter((item) => RESTAURANT_ITEMS[item.kind].role !== role);
      expect(missingToOpen(restaurantPlan(without)), role).toHaveLength(1);
    }
  });

  it("only counts a chair at the end of a table as a seat", () => {
    const moved = withPiece(STARTING_RESTAURANT_LAYOUT, { id: "chair-1", kind: "chair-oak", tx: 9, ty: 11 });
    expect(restaurantPlan(moved).seats).toHaveLength(3);
  });

  it("lets decor add ambiance without taking a walking square", () => {
    const palm = withPiece(STARTING_RESTAURANT_LAYOUT, { id: "p", kind: "palm", tx: 9, ty: 9 });
    expect(restaurantLayoutProblem(palm)).toBeNull();
    expect(restaurantBlocked(palm)).toEqual(restaurantBlocked(STARTING_RESTAURANT_LAYOUT));
    expect(restaurantPlan(palm).ambiance).toBe(restaurantPlan(STARTING_RESTAURANT_LAYOUT).ambiance + RESTAURANT_ITEMS.palm.ambiance);
  });

  it("lets two-square decor stand in the way, so nobody walks through it", () => {
    for (const kind of RESTAURANT_ITEM_KINDS) {
      const { group, on, w, solid } = RESTAURANT_ITEMS[kind];
      expect(solid, kind).toBe(group === "working" || (on === "floor" && w > 1));
    }
    const piano = withPiece(STARTING_RESTAURANT_LAYOUT, { id: "p", kind: "piano", tx: 9, ty: 12 });
    expect(restaurantBlocked(piano).has("9,12") && restaurantBlocked(piano).has("10,12")).toBe(true);
  });

  it("stops at the most seats it takes, whatever the chairs are", () => {
    const spots = Array.from({ length: 33 }, (_, i) => ({ tx: 1 + (i % 11), ty: 12 + Math.floor(i / 11) * 2 }));
    const kinds = ["chair-oak", "chair-dark", "booth-tan"] as const;
    const chairs = spots.map((spot, i) => ({ id: `c${i}`, kind: kinds[Math.floor(i / 11)], tx: spot.tx, ty: spot.ty }));
    const room = STARTING_RESTAURANT_LAYOUT.filter((item) => RESTAURANT_ITEMS[item.kind].role !== "chair");
    expect(restaurantLayoutProblem([...room, ...chairs.slice(0, MAX_SEATS)])).toBeNull();
    expect(restaurantLayoutProblem([...room, ...chairs])).toBe("max");
  });

  it("refuses furniture in the wrong place", () => {
    const put = (kind: (typeof RESTAURANT_ITEM_KINDS)[number], tx: number, ty: number) => restaurantLayoutProblem(withPiece(STARTING_RESTAURANT_LAYOUT, { id: "new", kind, tx, ty }));
    expect(put("stove", 9, 9)).toBe("kitchen");
    expect(put("table-wood", 27, 4)).toBe("dining");
    expect(put("table-wood", 16, 19)).toBe("door");
    expect(put("table-wood", 7, 7)).toBe("taken");
    expect(put("painting", 5, 6)).toBe("wall");
    expect(put("painting", 3, 1)).toBe("taken");
    // The sink and the fridge stand in front of the wall behind them.
    expect(put("botanical", 23, 1)).toBe("taken");
    expect(put("botanical", 31, 1)).toBe("taken");
    expect(put("palm", 0, 6)).toBe("edge");
    expect(put("stove", 31, 3)).toBe("path");
  });

  it("has a picture for every piece in both venues", () => {
    for (const venue of ["restaurant", "bakery"] as const)
      for (const kind of RESTAURANT_ITEM_KINDS) for (const faces of ["l", "r"] as const) expect(restaurantPieces(kind, faces, venue).length, kind).toBeGreaterThan(0);
  });

  it("draws every standing piece no wider than the squares it takes, give or take a lip", () => {
    for (const kind of RESTAURANT_ITEM_KINDS) {
      const { w } = RESTAURANT_ITEMS[kind];
      for (const faces of ["l", "r"] as const) for (const piece of restaurantPieces(kind, faces)) {
        expect(piece.w, kind).toBeLessThanOrEqual(w * 16 + 8);
      }
    }
  });

  it("gives the bakery the restaurant's floor plan in its own pictures", () => {
    const cells = (look: typeof area) => [look.blocked, look.props.flatMap((prop) => prop.blocks).sort()];
    expect(cells(bakery)).toEqual(cells(area));
    for (const key of ["kitchen", "door", "use", "wallTaken", "width", "height"] as const) expect(bakery[key]).toEqual(area[key]);
  });

  it("opens both new rooms with four seats and nothing in the way", () => {
    for (const venue of ["restaurant", "bakery"] as const) {
      const { layout } = newRestaurant("p1", at(10), venue);
      expect(restaurantLayoutProblem(layout)).toBeNull();
      expect(restaurantPlan(layout).seats).toHaveLength(STARTING_SEATS);
    }
  });
});

describe("shifts", () => {
  it("brings one more guest to each shift for every seat past the first four, up to the seat limit", () => {
    expect([4, 8, 32, 40].map((seats) => [guestsFor("lunch", seats), guestsFor("dinner", seats)])).toEqual([[10, 18], [14, 22], [38, 46], [38, 46]]);
    expect(guestsFor("lunch", 2)).toBe(10);
    expect(guestsFor("lunch", 8, "bakery")).toBe(16);
    expect(arrivalsOn(7, D, 8)).toHaveLength(14 + 22);
  });

  it("never moves a guest's time or order when seats are added, so a room changed mid-shift counts each once", () => {
    for (const venue of ["restaurant", "bakery"] as const) {
      const all = arrivalsOn(7, D, 32, venue);
      const byId = new Map(all.map((guest) => [guest.id, guest]));
      for (const seats of [4, 5, 12]) for (const guest of arrivalsOn(7, D, seats, venue)) expect(byId.get(guest.id), guest.id).toEqual(guest);
      expect(all.map((guest) => guest.at)).toEqual(all.map((guest) => guest.at).toSorted((a, b) => a - b));
      for (const guest of all) expect(shiftAt(guest.at, venue), guest.id).toBe(guest.shift);
    }
  });

  it("runs lunch 11 to 2 and dinner 5 to 10", () => {
    expect([10.9, 11, 13.9, 14, 16.9, 17, 21.9, 22].map((hour) => shiftAt(at(hour)))).toEqual([null, "lunch", "lunch", null, null, "dinner", "dinner", null]);
    for (const guest of arrivalsOn(7, D, 4)) expect(shiftAt(guest.at)).toBe(guest.shift);
  });

  it("walks a ticket through every status in order", () => {
    const day = watched(open(), at(23));
    const seen = new Map<string, string[]>();
    for (let t = at(11); t < at(14.5); t += 250) {
      for (const ticket of settleRestaurant(day, t).shift.tickets) {
        const list = seen.get(ticket.id) ?? [];
        const status = ticketStatus(ticket);
        if (list.at(-1) !== status) list.push(status);
        seen.set(ticket.id, list);
      }
    }
    const order = ["created", "prepping", "cooking", "plated", "served", "cleared"];
    expect(seen.size).toBeGreaterThan(4);
    for (const list of seen.values()) expect(list.map((status) => order.indexOf(status))).toEqual([...list.map((status) => order.indexOf(status))].sort((a, b) => a - b));
    expect([...seen.values()].flat()).toContain("cleared");
  });

  it("comes out the same settled in one jump or in many", () => {
    for (const presentUntil of [0, at(12.3), at(23)]) {
      const start = watched(open(), presentUntil);
      let stepped = start;
      for (let t = at(10); t <= at(23); t += 1_731) stepped = settleRestaurant(stepped, t);
      stepped = settleRestaurant(stepped, at(23));
      const jumped = settleRestaurant(start, at(23));
      expect(stepped.till.wages).toBeCloseTo(jumped.till.wages, 6);
      expect({ ...stepped, till: { ...stepped.till, wages: 0 } }).toEqual({ ...jumped, till: { ...jumped.till, wages: 0 } });
    }
  });

  it("takes ingredients the moment a guest orders, and never more than the fridge has", () => {
    const start = watched(open({ fridge: { flour: 2 }, menu: { lunch: ["bread"], dinner: [] } }), at(23));
    let ordered = 0;
    for (let t = at(11); t < at(14); t += 200) {
      const now = settleRestaurant(start, t);
      ordered = Math.max(ordered, now.shift.tickets.length + now.shift.served);
      expect((now.fridge.flour ?? 0) + now.shift.tickets.length + now.shift.served + 0).toBeGreaterThanOrEqual(2);
      expect(platesLeft(now.fridge, "bread")).toBeGreaterThanOrEqual(0);
    }
    const after = settleRestaurant(start, at(15));
    expect(fridgeTotal(after.fridge)).toBe(0);
    expect(after.shift.served).toBe(2);
    expect(after.shift.served + after.shift.lost).toBe(10);
  });

  it("earns while the player is away, held to the crew's pace and the fridge", () => {
    const one = settleRestaurant(open(), at(23));
    const two = settleRestaurant(open({ staff: [...CREW, { name: "nell", role: "cook" }], layout: [...STARTING_RESTAURANT_LAYOUT, { id: "s2", kind: "stove", tx: 15, ty: 2 }] }), at(23));
    expect(one.shift.served).toBeGreaterThan(10);
    expect(two.shift.served).toBeGreaterThanOrEqual(one.shift.served);
    expect(one.shift.tickets).toEqual([]);
    expect(settleRestaurant(open({ fridge: {} }), at(23)).till.takings).toBe(0);
  });

  it("serves nobody without a cook, unless the player cooks", () => {
    const state = open({ staff: [] });
    expect(crewPace({ plan: restaurantPlan(state.layout), staff: [] }).heldBy).toBe("cook");
    expect(settleRestaurant(state, at(23)).shift.served).toBe(0);
    const solo = settleRestaurant(watched(state, at(23)), at(11.5));
    expect(solo.shift.tickets.length).toBeGreaterThan(0);
    expect(ticketFor(solo.shift.tickets, "prep", restaurantPlan(state.layout))?.by).toBeNull();
  });

  it("gives a ticket back to the queue when the player's hold runs out", () => {
    const busy = settleRestaurant(watched(open({ staff: [] }), at(23)), at(11.4));
    const ticket = busy.shift.tickets[0];
    const now = busy.shift.at;
    const held = { ...busy, shift: { ...busy.shift, tickets: [{ ...ticket, by: YOU, from: now, until: now + SERVICE.lockMs }] } };
    expect(settleRestaurant(held, now + SERVICE.lockMs - 1).shift.tickets[0].by).toBe(YOU);
    expect(settleRestaurant(held, now + SERVICE.lockMs + 1).shift.tickets.find((t) => t.id === ticket.id)?.by).toBeNull();
    // And a cook on the staff picks it straight back up.
    const crewed = { ...held, staff: CREW };
    expect(settleRestaurant(crewed, now + SERVICE.lockMs + 1).shift.tickets.find((t) => t.id === ticket.id)?.by).toBe("omar");
  });

  it("finishes the plates on the go when the player leaves", () => {
    const start = watched(open(), at(12));
    const before = settleRestaurant(start, at(12));
    expect(before.shift.tickets.length).toBeGreaterThan(0);
    const after = settleRestaurant(start, at(12) + 1);
    expect(after.shift.tickets).toEqual([]);
    expect(after.shift.served).toBeGreaterThan(before.shift.served);
  });

  it("stops at a full till, however long the player is gone", () => {
    const day = SERVICE.tillDays;
    const start = open({ fridge: Object.fromEntries(INGREDIENTS.map((item) => [item, 1e6])) as Fridge });
    const full = settleRestaurant(start, start.till.openedAt + day * DAY);
    const later = settleRestaurant(start, start.till.openedAt + day * DAY * 3);
    expect(later.till).toEqual(full.till);
    expect(later.shift.at).toBe(start.till.openedAt + day * DAY * 3);
  });

  it("pays the Market's own wages over the open hours", () => {
    const wages = settleRestaurant(open(), at(10, D + 1)).till.wages;
    expect(wages).toBeCloseTo(wagesPerOpenHour(CREW) * 8, 6);
  });

  it("pays more for good cooking and a nicer room, within bounds", () => {
    const plain = ticketPay({ dish: "meat_pie", scores: {} }, 0, 0);
    expect(plain).toBe(dishPrice("meat_pie"));
    const best = ticketPay({ dish: "meat_pie", scores: { prep: 1, cook: 1, plate: 1 } }, 10_000, 0);
    expect(best).toBeGreaterThan(plain);
    expect(best).toBeLessThanOrEqual(Math.ceil(plain * 1.3 * 1.25) + 1);
  });

  it("locks the menu and floor during a shift, but not once there's nothing to serve", () => {
    expect(inService(open(), at(12))).toBe(true);
    expect(inService(open(), at(15))).toBe(false);
    expect(inService(open({ fridge: {} }), at(12))).toBe(false);
  });
});

describe("the cooking games", () => {
  it("scores perfect play full and no play nothing", () => {
    for (let seed = 1; seed < 40; seed++) {
      expect(chopScore(seed, chopBeats(seed))).toBe(1);
      expect(plateScore(seed, plateOrder(seed))).toBe(1);
      expect(chopScore(seed, [])).toBe(0);
      expect(plateScore(seed, [])).toBe(0);
      expect(heatScore(seed, [])).toBe(0);
      // Hold below the target, let go above it.
      const presses: number[] = [];
      let level = 0.3;
      let held = false;
      for (let ms = 0; ms < HEAT.lengthMs; ms += HEAT.stepMs) {
        const want: boolean = level < heatTarget(seed, ms) - (held ? -0.04 : 0.04);
        if (want !== held) {
          presses.push(ms);
          held = want;
        }
        level = heatStep(level, held);
      }
      const turns = turnTimes(seed).map((ms) => ms + SECONDARY);
      expect(presses.length + turns.length).toBeLessThanOrEqual(MAX_PRESSES);
      expect(cookScore("cook", seed, presses, "fish_fry")).toBeLessThanOrEqual(0.65);
      expect(cookScore("cook", seed, [...presses, ...turns], "fish_fry")).toBeGreaterThan(0.95);
      const sides = foldSides(seed);
      const folds = chopBeats(seed).map((ms, i) => ms + SECONDARY * sides[i]);
      expect(cookScore("prep", seed, folds, "bread")).toBe(1);
      expect(cookScore("prep", seed, folds.map((press, i) => press + (sides[i] ? -SECONDARY : SECONDARY)), "bread")).toBe(0);
      expect(heatScore(seed, presses)).toBeGreaterThan(0.95);
    }
  });

  it("punishes mashing", () => {
    const mash = Array.from({ length: 40 }, (_, i) => i * 100);
    for (let seed = 1; seed < 20; seed++) expect(chopScore(seed, mash)).toBeLessThan(0.1);
  });

  it("stays between 0 and 1 for any presses", () => {
    for (const step of COOK_STEPS) for (const presses of [[], [0], [-5, 1e9], Array(40).fill(0) as number[]]) {
      const score = cookScore(step, 3, presses);
      expect(score).toBeGreaterThanOrEqual(0);
      expect(score).toBeLessThanOrEqual(1);
    }
  });
});

describe("what the owner is told to do", () => {
  it("names the shift that is on, or the next one", () => {
    const title = (hour: number) => restaurantStatus(open(), at(hour)).title;
    expect(title(9)).toBe("Lunch opens at 11:00 AM");
    expect(title(12)).toBe("Lunch, until 2:00 PM");
    expect(title(15)).toBe("Dinner opens at 5:00 PM");
    expect(title(20)).toBe("Dinner, until 10:00 PM");
    expect(title(23)).toBe("Lunch opens at 11:00 AM");
  });

  it("says the first thing in the way, then nothing", () => {
    const fix = (over: Partial<RestaurantState>) => restaurantStatus(open(over), at(9)).fix;
    expect(fix({ layout: STARTING_RESTAURANT_LAYOUT.filter((item) => item.kind !== "stove"), staff: [] })).toMatch(/a stove/);
    expect(fix({ menu: { lunch: [], dinner: ["stew"] } })).toMatch(/nothing on the lunch menu/);
    expect(fix({ fridge: {} })).toMatch(/fridge can't make anything on the lunch menu/);
    expect(fix({ staff: [] })).toMatch(/no cook/);
    expect(fix({})).toBeNull();
  });
});
