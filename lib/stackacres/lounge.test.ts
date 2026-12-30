import { describe, expect, it } from "vitest";
import { LOUNGE_ECONOMY, loungeForecast, loungeKitchenNote, loungeMealPrice, loungeView, newLoungeState, settleLounge } from "./lounge";

const T0 = new Date("2026-12-14T12:00:00.000Z");
const after = (hours: number) => new Date(T0.getTime() + hours * 3_600_000);

describe("the Lounge kitchen", () => {
  it("serves nothing, and banks nothing, while it has no stock", () => {
    const state = newLoungeState(T0);
    const settled = settleLounge(state, after(5));
    expect(settled.till.takings).toBe(0);
    expect(settled.stock).toEqual({});
  });

  it("serves the stocked meals in order at its hourly rate", () => {
    const state = { ...newLoungeState(T0), stock: { bread: 1, cake: 2 } };
    const settled = settleLounge(state, after(1));
    expect(settled.stock).toEqual({ cake: 1 });
    expect(settled.till.takings).toBe(loungeMealPrice("bread") + loungeMealPrice("cake"));
  });

  it("keeps a part-served hour for the next settle", () => {
    const state = { ...newLoungeState(T0), stock: { bread: 5 } };
    const first = settleLounge(state, after(0.75));
    expect(first.stock.bread).toBe(4);
    const second = settleLounge({ ...state, stock: first.stock, till: first.till }, after(1));
    expect(second.stock.bread).toBe(3);
  });

  it("does not bank the time it stood empty for a meal stocked later", () => {
    const empty = settleLounge(newLoungeState(T0), after(10));
    const stocked = { stock: { bread: 3 }, till: empty.till };
    const soon = settleLounge(stocked, after(10.5));
    expect(soon.till.takings).toBe(loungeMealPrice("bread"));
    expect(soon.stock.bread).toBe(2);
  });

  it("recovers stock saved after the original empty till had expired", () => {
    const fresh = newLoungeState(T0);
    const state = { ...fresh, stock: { bread: 3 }, till: { ...fresh.till, since: after(25).toISOString() } };

    const recovered = settleLounge(state, after(25.5));

    expect(recovered.stock).toEqual({ bread: 2 });
    expect(recovered.till.takings).toBe(loungeMealPrice("bread"));
    expect(recovered.till.openedAt).toBe(after(25).toISOString());
  });

  it("says how many more meals would last until the till is full", () => {
    const state = { ...newLoungeState(T0), stock: { bread: 10 }, version: 1 };
    const seen = loungeView(state, after(2.25));
    expect(loungeKitchenNote(seen)).toBe("38 more meals would keep it serving until the till is full.");
    expect(seen.ahead).toMatchObject({ meals: 6, left: {} });
    const filled = settleLounge({ stock: { bread: 48 }, till: state.till }, after(24));
    expect(filled.stock).toEqual({});
    expect(loungeKitchenNote(loungeView({ ...state, stock: { bread: 48 } }, after(2.25)))).toBeNull();
    expect(loungeKitchenNote(loungeView({ ...state, stock: { bread: 90 } }, after(30)))).toBeNull();
    expect(loungeKitchenNote(loungeView({ ...state, stock: {} }, T0))).toBeNull();
  });

  it("stops taking money once the till has held a day", () => {
    const state = { ...newLoungeState(T0), stock: { bread: 500 } };
    const settled = settleLounge(state, after(100));
    const day = LOUNGE_ECONOMY.servesPerHour * LOUNGE_ECONOMY.tillHoldsHours;
    expect(settled.till.takings).toBe(day * loungeMealPrice("bread"));
    expect(settled.stock.bread).toBe(500 - day);
  });
});

describe("what the kitchen earns from here", () => {
  const stocked = (stock: object) => ({ ...newLoungeState(T0), stock });

  it("promises what the settlement pays, from a fresh till and part way through one", () => {
    for (const stock of [{ bread: 3 }, { bread: 48, cake: 48 }, { meat_pie: 7, cake: 500 }]) {
      for (const hours of [0, 0.75, 1, 20]) {
        const start = settleLounge(stocked(stock), after(hours));
        const ahead = loungeForecast(start, after(hours));
        if (!ahead) continue;
        const then = settleLounge(start, new Date(ahead.servedBy));
        expect(then.till.takings).toBe(ahead.pay);
        expect(settleLounge(start, after(1000)).till.takings).toBe(ahead.pay);
        expect(settleLounge(start, new Date(Date.parse(ahead.servedBy) - 1000)).till.takings).toBeLessThan(ahead.pay);
      }
    }
  });

  it("shows cakes waiting behind a day of bread", () => {
    expect(loungeForecast(stocked({ bread: 48, cake: 48 }), T0)).toMatchObject({
      meals: 48,
      pay: 48 * loungeMealPrice("bread"),
      left: { cake: 48 },
    });
  });

  it("has nothing to promise with no food or a full till", () => {
    expect(loungeForecast(stocked({}), T0)).toBeNull();
    const full = settleLounge(stocked({ bread: 500 }), after(30));
    expect(loungeForecast(full, after(30))).toBeNull();
  });
});
