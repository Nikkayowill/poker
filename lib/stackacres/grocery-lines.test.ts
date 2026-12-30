import { describe, expect, it } from "vitest";
import { STARTING_CREW, STORE_STAFF } from "@/lib/stackacres-td/store-cast";
import { freshTill, groceryRates, settleTill } from "./grocery-economy";
import { DEFAULT_GROCERY_LAYOUT, layoutCapacity } from "./grocery-layout";
import { bareProducePerHour, binBlock, newMarketDay, sellTimeLine, serviceNow } from "./grocery-lines";

const layout = DEFAULT_GROCERY_LAYOUT;
const ratesOf = (staff: readonly string[], room = layout) => groceryRates(staff, layoutCapacity(room));
const HOUR = 3_600_000;
const start = new Date("2026-12-30T00:00:00Z");
const after = (hours: number) => new Date(start.getTime() + hours * HOUR);

describe("what the Market says about itself", () => {
  it("quotes a new owner what a day's till really pays with bare shelves", () => {
    const { till } = settleTill(freshTill(start), {}, ratesOf(STARTING_CREW), after(24));
    expect(newMarketDay()).toBe(Math.floor(till.takings - till.wages));
    expect(newMarketDay()).toBeGreaterThan(0);
  });

  it("says how long a delivery takes to sell, counting what is already waiting", () => {
    const rates = ratesOf(STARTING_CREW);
    expect(sellTimeLine("milk", 24, {}, rates)).toBe("Sells about 2.4 a real hour, so it's all gone in about 10 real hours.");
    expect(sellTimeLine("milk", 24, { cheese: 24 }, rates)).toContain("about 20 real hours");
    // The till agrees: ten hours sells 24.
    expect(settleTill(freshTill(start), { milk: 24 }, rates, after(10.01)).stock.milk).toBe(0);
    expect(sellTimeLine("milk", 24, {}, ratesOf([]))).toBeNull();
  });

  it("names the missing worker, not a fixture that is already there", () => {
    const shop = (staff: readonly string[], room = layout) => ({ staff, layout: room, rates: ratesOf(staff, room) });
    const without = (job: string) => STORE_STAFF.filter((person) => person.job !== job).map((person) => person.name);
    const everyone = STORE_STAFF.map((person) => person.name);
    expect(binBlock("produce", shop(everyone))).toBeNull();
    expect(binBlock("produce", shop(without("produce")))).toBe("Hire a produce clerk to sell this.");
    expect(binBlock("cold-goods", shop(without("stocker")))).toBe("Hire a stocker to sell this.");
    expect(binBlock("bakery", shop(without("cashier")))).toBe("Hire a cashier to sell this.");
    expect(binBlock("produce", shop(everyone, []))).toBe("Needs a Produce Island on the floor to sell.");
  });

  it("doesn't call a shop with bare islands fully served", () => {
    const rates = ratesOf(STORE_STAFF.map((person) => person.name));
    const sold = (stock: { carrot?: number }) => settleTill(freshTill(start), stock, { ...rates, wagesPerHour: 0 }, after(20)).till.takings / 6;
    expect(serviceNow({ carrot: 10_000 }, rates)).toBe(rates.service);
    // With bare islands the till rings up only what the staples sell, which is the share this says.
    expect(serviceNow({}, rates)).toBeCloseTo((sold({}) / 20 / rates.soldPerHour) * rates.service, 1);
    expect(bareProducePerHour({}, rates)).toBeGreaterThan(30);
    expect(bareProducePerHour({ carrot: 1 }, rates)).toBe(0);
  });
});
