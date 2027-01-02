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
    const context = { ...ready, employeeShift: true, status: { title: "Closed", fix: "There's no cook. Work the kitchen yourself or hire one.", where: "hiring" as const } };
    expect(managerGreeting(context)).toContain("Welcome to the shift");
    expect(managerShiftOffer(context)).toContain("prep board");
  });

  it("lets an owner cover an understaffed kitchen", () => {
    const context = { ...ready, status: { title: "Closed", fix: "There's no cook. Work the kitchen yourself or hire one.", where: "hiring" as const } };
    expect(managerGreeting(context)).toContain("Welcome to the shift");
    expect(managerShiftOffer(context)).toContain("prep board");
  });

  it("introduces himself once", () => {
    expect(managerGreeting({ ...ready, visits: 0 })).toContain("I am Marlowe");
    expect(managerGreeting({ ...ready, visits: 4 })).toBe("Good to see you again. Check in with me before you take a station.");
    expect(managerGreeting({ ...ready, visits: 4, staffCount: 0 })).not.toContain("I am Marlowe");
  });

  it("greets the owner as the owner, with what the till really holds", () => {
    const owner = { ...ready, owner: true };
    expect(managerGreeting({ ...owner, visits: 0 })).toContain("you own it");
    expect(managerGreeting({ ...owner, visits: 1, tillPay: 1340 })).toContain("The till is holding 1,340 Gold for you.");
    expect(managerGreeting({ ...owner, visits: 1, tillPay: 0 })).toContain("nothing in the till yet");
    expect(managerGreeting({ ...owner, visits: 1, tillPay: 50, hasOpenOrders: true })).toContain("It is your kitchen.");
    expect(managerGreeting({ ...owner, visits: 1 })).not.toContain("Check in with me");
  });

  it("mentions the Market only to the farmer who bought it, and not every time", () => {
    const owner = { ...ready, owner: true, tillPay: 10 };
    expect(managerGreeting({ ...owner, visits: 2, ownsMarket: true })).toContain("The Market looks better in your hands");
    expect(managerGreeting({ ...owner, visits: 3, ownsMarket: true })).not.toContain("The Market");
    expect(managerGreeting({ ...owner, visits: 2, ownsMarket: false })).not.toContain("The Market");
  });

  it("still tells the owner what is stopping the room, without starting over", () => {
    const blocked = { ...ready, owner: true, visits: 3, status: { title: "Closed", fix: "Put out a prep board to open." } };
    expect(managerGreeting(blocked)).toBe("We can't open yet. Put out a prep board to open.");
  });
});
