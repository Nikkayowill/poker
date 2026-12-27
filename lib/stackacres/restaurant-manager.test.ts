import { describe, expect, it } from "vitest";
import { managerGreeting, managerNeedsLine, managerShiftOffer } from "./restaurant-manager";

const ready = {
  hour: 12,
  status: { title: "Lunch", fix: null },
  staffCount: 1,
  hasOpenOrders: false,
};

describe("restaurant manager dialogue", () => {
  it("greets a player with the current social context", () => {
    expect(managerGreeting(ready)).toContain("Marlowe, the manager");
    expect(managerGreeting({ ...ready, hasOpenOrders: true })).toContain("live order");
  });

  it("explains a blocked room instead of approving work", () => {
    const context = { ...ready, status: { title: "Closed", fix: "Put out a prep board to open." } };
    expect(managerGreeting(context)).toContain("put out a prep board");
    expect(managerShiftOffer(context)).toBe("Not yet. Put out a prep board to open.");
    expect(managerNeedsLine(context)).toBe("Put out a prep board to open.");
  });

  it("gives a new kitchen a human-sized first job", () => {
    expect(managerNeedsLine({ ...ready, staffCount: 0 })).toContain("cover the kitchen");
    expect(managerShiftOffer(ready)).toContain("prep board");
  });
});
