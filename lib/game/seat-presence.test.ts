import { describe, expect, test } from "vitest";
import type { PublicSeat } from "./types";
import { isBotAway, isChallengeableSeat } from "./seat-presence";

function makeSeat(overrides: Partial<PublicSeat> = {}): PublicSeat {
  return {
    id: "seat-1",
    name: "Table Captain",
    initials: "TC",
    accent: "#000",
    avatarUrl: null,
    avatarPreset: "default",
    avatarCosmetic: "default",
    cardBackCosmetic: "default",
    position: 0,
    isHuman: false,
    profileId: null,
    botIdentity: 0,
    personality: "ROCK",
    stack: 1000,
    status: "active",
    holeCards: [],
    streetBet: 0,
    committed: 0,
    acted: false,
    actedAtBet: null,
    lastAction: null,
    missedTurns: 0,
    vpip: false,
    reseatEligibleAt: null,
    handLabel: null,
    isDealer: false,
    isCurrent: false,
    isSmallBlind: false,
    isBigBlind: false,
    isMine: false,
    isOpen: true,
    ...overrides,
  };
}

describe("isBotAway", () => {
  test("a bot that voluntarily left (out + reseatEligibleAt set) is away", () => {
    const seat = makeSeat({ status: "out", stack: 0, reseatEligibleAt: "2026-08-05T00:00:00.000Z" });
    expect(isBotAway(seat)).toBe(true);
  });

  const notAwayCases: Array<[string, Partial<PublicSeat>]> = [
    ["an active seat", { status: "active", reseatEligibleAt: null }],
    ["a seat merely folded this hand", { status: "folded", reseatEligibleAt: null }],
    ["an all-in seat", { status: "all-in", reseatEligibleAt: null }],
    ["an 'out' seat with no reseatEligibleAt", { status: "out", stack: 0, reseatEligibleAt: null }],
  ];
  for (const [label, overrides] of notAwayCases) {
    test(`${label} is not away`, () => {
      expect(isBotAway(makeSeat(overrides))).toBe(false);
    });
  }

  test("reseatEligibleAt alone, without status out, is not away", () => {
    const seat = makeSeat({ status: "active", reseatEligibleAt: "2026-08-05T00:00:00.000Z" });
    expect(isBotAway(seat)).toBe(false);
  });
});

describe("isChallengeableSeat", () => {
  test("a registered opponent is challengeable", () => {
    const seat = makeSeat({ isHuman: true, isMine: false, profileId: "profile-1" });
    expect(isChallengeableSeat(seat)).toBe(true);
  });

  const notChallengeableCases: Array<[string, Partial<PublicSeat>]> = [
    ["a bot", { isHuman: false, isMine: false, profileId: null }],
    ["your own seat", { isHuman: true, isMine: true, profileId: "profile-1" }],
    ["a human seat with no profileId (a guest)", { isHuman: true, isMine: false, profileId: null }],
  ];
  for (const [label, overrides] of notChallengeableCases) {
    test(`${label} is not challengeable`, () => {
      expect(isChallengeableSeat(makeSeat(overrides))).toBe(false);
    });
  }
});
