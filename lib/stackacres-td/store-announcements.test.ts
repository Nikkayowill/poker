import { describe, expect, it } from "vitest";
import { mulberry32 } from "@/lib/seeded-random";
import { StoreAnnouncer, type StoreState } from "./store-announcements";

const state = (over: Partial<StoreState> = {}): StoreState => ({ hour: 11, day: 3, open: true, shoppers: 8, impatient: 0, delivered: false, ...over });
const announcer = (seed = 1) => new StoreAnnouncer(mulberry32(seed));

describe("the grocery's speaker", () => {
  it("opens the day once, and closes it with a warning and a last call, once each", () => {
    const a = announcer();
    expect(a.next(state({ hour: 7.1 }))).toMatch(/open|welcome/i);
    expect(a.next(state({ hour: 7.2 }))).not.toMatch(/We are open|Welcome in|We are now open/);
    expect(a.next(state({ hour: 20.6 }))).toMatch(/half an hour/i);
    expect(a.next(state({ hour: 20.7 }))).not.toMatch(/half an hour/i);
    expect(a.next(state({ hour: 20.95 }))).toMatch(/closing|last call/i);
    expect(a.next(state({ hour: 21.1, open: false }))).not.toMatch(/closing now|last call/i);
  });

  it("says a notice again if it was never confirmed as heard, and not again once it was", () => {
    const a = announcer();
    const first = a.due(state({ hour: 7.1 }));
    expect(first?.text).toMatch(/open|welcome/i);
    // The listener left before it was spoken: nothing was confirmed, so it is due again.
    expect(a.due(state({ hour: 7.2 }))).not.toBeNull();
    a.due(state({ hour: 7.2 }))?.confirm();
    expect(a.due(state({ hour: 7.3 }))).toBeNull();
  });

  it("welcomes the owner with what the tills have really taken", () => {
    expect(announcer().ownerIn(1250.9)).toMatch(/owner.*The tills have taken 1,250 Gold since they were last emptied\.$/);
    expect(announcer().ownerIn(0)).not.toContain("Gold");
  });
});
