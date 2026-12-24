import { describe, expect, it } from "vitest";
import { LOUNGE_ECONOMY, freshLoungeTill, loungeMealPrice, loungeView, newLoungeState, settleLounge } from "./lounge";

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

  it("stops taking money once the till has held a day", () => {
    const state = { ...newLoungeState(T0), stock: { bread: 500 } };
    const settled = settleLounge(state, after(100));
    const day = LOUNGE_ECONOMY.servesPerHour * LOUNGE_ECONOMY.tillHoldsHours;
    expect(settled.till.takings).toBe(day * loungeMealPrice("bread"));
    expect(settled.stock.bread).toBe(500 - day);
  });

  it("prices a meal a little above the general store", () => {
    expect(loungeMealPrice("bread")).toBe(32);
    expect(loungeMealPrice("cake")).toBe(237);
  });

  it("shows a Lounge nobody owns as for sale", () => {
    const view = loungeView(null, T0);
    expect(view.owned).toBe(false);
    expect(view.till.pay).toBe(0);
  });

  it("starts a fresh till empty", () => {
    expect(freshLoungeTill(T0).takings).toBe(0);
  });
});
