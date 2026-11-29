import { describe, expect, it } from "vitest";
import { seededRandom } from "./npc-routine";
import { StoreAnnouncer, type StoreState } from "./store-announcements";

const state = (over: Partial<StoreState> = {}): StoreState => ({ hour: 11, day: 3, open: true, shoppers: 8, impatient: 0, delivered: false, ...over });
const announcer = (seed = 1) => new StoreAnnouncer(seededRandom(seed));

describe("the grocery's speaker", () => {
  it("is silent when the shop is shut and empty", () => {
    expect(announcer().next(state({ open: false, shoppers: 0, hour: 3 }))).toBeNull();
  });

  it("opens the day once, and closes it with a warning and a last call, once each", () => {
    const a = announcer();
    expect(a.next(state({ hour: 7.1 }))).toMatch(/open|welcome/i);
    expect(a.next(state({ hour: 7.2 }))).not.toMatch(/We are open|Welcome in|We are now open/);
    expect(a.next(state({ hour: 20.6 }))).toMatch(/half an hour/i);
    expect(a.next(state({ hour: 20.7 }))).not.toMatch(/half an hour/i);
    expect(a.next(state({ hour: 20.95 }))).toMatch(/closing|last call/i);
    expect(a.next(state({ hour: 21.1, open: false }))).not.toMatch(/closing now|last call/i);
  });

  it("says them again the next day", () => {
    const a = announcer();
    a.next(state({ hour: 7.1, day: 3 }));
    expect(a.next(state({ hour: 7.1, day: 4 }))).toMatch(/open|welcome/i);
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

  it("announces a delivery when one has landed", () => {
    expect(announcer().next(state({ delivered: true }))).toMatch(/deliver|stock/i);
  });

  it("asks for patience and help when the queues are long", () => {
    expect(announcer().next(state({ impatient: 3 }))).toMatch(/registers|patience|waiting|busy/i);
  });

  it("mentions market day only on market day", () => {
    const lines = (day: number) => {
      const a = announcer(2);
      return Array.from({ length: 200 }, () => a.next(state({ day, hour: 12 }))).join(" ");
    };
    expect(lines(6)).toMatch(/market day/i);
    expect(lines(3)).not.toMatch(/market day/i);
  });

  it("does not repeat a line until it has used the others", () => {
    const a = announcer(3);
    const lines = Array.from({ length: 6 }, () => a.next(state({ shoppers: 10 })));
    expect(new Set(lines).size).toBe(6);
  });

  it("keeps every line short and plain", () => {
    const a = announcer(4);
    for (let i = 0; i < 300; i++) {
      const line = a.next(state({ hour: 7 + (i % 14), day: i % 14, impatient: i % 5, shoppers: i % 20, delivered: i % 11 === 0 }));
      if (!line) continue;
      expect(line.length, line).toBeLessThanOrEqual(80);
      expect(line, line).not.toMatch(/—|–/);
      expect(line, line).toMatch(/[.!]$/);
    }
  });
});
