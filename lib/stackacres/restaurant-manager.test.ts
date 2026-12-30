import { describe, expect, it } from "vitest";
import { managerFixLabel, managerGreeting, managerShiftOffer } from "./restaurant-manager";

const ready = {
  status: { title: "Lunch", fix: null },
  staffCount: 1,
  hasOpenOrders: false,
  employeeShift: false,
};

describe("restaurant manager dialogue", () => {
  it("greets a player with the current social context", () => {
    expect(managerGreeting(ready)).toContain("Marlowe, the manager");
    expect(managerGreeting({ ...ready, hasOpenOrders: true })).toContain("live order");
  });

  it("explains a blocked room instead of approving work", () => {
    const context = { ...ready, status: { title: "Closed", fix: "Put out a prep board to open." } };
    expect(managerGreeting(context)).toContain("We can't open yet. Put out a prep board to open.");
    expect(managerShiftOffer(context)).toBe("Not yet. Put out a prep board to open.");
  });

  it("offers the owner the screen that fixes a blocked room, and work once it can open", () => {
    const empty = { ...ready, status: { title: "Lunch", fix: "The fridge can't make anything on the lunch menu.", where: "fridge" as const } };
    expect(managerFixLabel(empty)).toBe("Stock the fridge");
    expect(managerFixLabel(ready)).toBeNull();
    const noCook = { ...ready, status: { title: "Lunch", fix: "There's no cook. Work the kitchen yourself or hire one.", where: "hiring" as const } };
    expect(managerFixLabel(noCook)).toBeNull();
    expect(managerFixLabel({ ...empty, employeeShift: true })).toBeNull();
  });

  it("tells a returning owner what the staff did, and what stops the room now", () => {
    const business = { served: 24, lost: 4, pay: 1677 };
    expect(managerGreeting({ ...ready, business })).toBe("Welcome back. Since you last emptied the till: 24 guests served, and 4 left without eating. There is 1,677 Gold in it.");
    expect(managerGreeting({ ...ready, business: { served: 1, lost: 0, pay: 0 } })).toBe("Welcome back. Since you last emptied the till: 1 guest served.");
    expect(managerGreeting({ ...ready, business: { served: 0, lost: 0, pay: 0 } })).toContain("I am Marlowe");
    const bare = { ...ready, business, status: { title: "Lunch", fix: "The fridge can't make anything on the lunch menu.", where: "fridge" as const } };
    expect(managerGreeting(bare)).toContain("We can't open again yet. The fridge");
    expect(managerGreeting({ ...ready, business: { ...business, why: "The wait was too long.", warning: "The fridge won't last." } }))
      .toBe("Welcome back. Since you last emptied the till: 24 guests served, and 4 left without eating. The wait was too long. There is 1,677 Gold in it. The fridge won't last.");
  });

  it("points a new shift at the prep board", () => {
    expect(managerShiftOffer(ready)).toContain("prep board");
  });

  it("welcomes a paid shift even when the public kitchen has no cook", () => {
    const context = { ...ready, employeeShift: true, status: { title: "Closed", fix: "There's no cook. Work the kitchen yourself or hire one." } };
    expect(managerGreeting(context)).toContain("Welcome to the shift");
    expect(managerShiftOffer(context)).toContain("prep board");
  });

  it("lets an owner cover an understaffed kitchen", () => {
    const context = { ...ready, status: { title: "Closed", fix: "There's no cook. Work the kitchen yourself or hire one." } };
    expect(managerGreeting(context)).toContain("Welcome to the shift");
    expect(managerShiftOffer(context)).toContain("prep board");
  });
});
