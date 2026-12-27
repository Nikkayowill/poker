import { describe, expect, it } from "vitest";
import { betFlightKind } from "./bet-flight";
import { MOTION } from "./chip-motion";

describe("classifying a flight", () => {
  it("calls a call a call", () => {
    expect(betFlightKind({ allIn: false, previousHighBet: 200, streetBet: 200 }))
      .toBe("call");
  });

  it("reads the first aggression of a street as a bet", () => {
    expect(betFlightKind({ allIn: false, previousHighBet: 0, streetBet: 50 }))
      .toBe("bet");
  });

  it("reads going past a standing bet as a raise", () => {
    expect(betFlightKind({ allIn: false, previousHighBet: 50, streetBet: 200 }))
      .toBe("raise");
  });

  it("lets all-in win over everything else", () => {
    expect(betFlightKind({ allIn: true, previousHighBet: 200, streetBet: 200 }))
      .toBe("all_in");
    expect(betFlightKind({ allIn: true, previousHighBet: 0, streetBet: 9_000 }))
      .toBe("all_in");
  });

  it("treats a posted blind as an opening bet", () => {
    expect(betFlightKind({ allIn: false, previousHighBet: 0, streetBet: 10 }))
      .toBe("bet");
  });

  it("classifies a short call rather than a raise", () => {
    expect(betFlightKind({ allIn: false, previousHighBet: 200, streetBet: 150 }))
      .toBe("call");
  });

  it("only ever produces a kind the timing table knows", () => {
    const cases = [
      { allIn: false, previousHighBet: 0, streetBet: 10 },
      { allIn: false, previousHighBet: 10, streetBet: 10 },
      { allIn: false, previousHighBet: 10, streetBet: 30 },
      { allIn: true, previousHighBet: 10, streetBet: 400 },
    ];
    for (const context of cases) {
      expect(MOTION[betFlightKind(context)]).toBeDefined();
    }
  });
});
