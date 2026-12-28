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
