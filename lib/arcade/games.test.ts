import { describe, expect, it } from "vitest";
import type { PlayerProfile } from "@/lib/profile/types";
import {
  ARCADE_GAMES,
  arcadeBlockedReason,
  playRailGames,
  toArcadeWallet,
  type ArcadeGame,
} from "./games";

const game = (over: Partial<ArcadeGame> = {}): ArcadeGame => ({
  id: "nonogram",
  name: "Nonogram",
  blurb: "",
  kind: "wager",
  entryCost: 250,
  status: "coming-soon",
  href: null,
  ...over,
});

describe("arcade catalogue", () => {
  it("keeps ids unique", () => {
    const ids = ARCADE_GAMES.map((entry) => entry.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("gives a route to every game that was actually built, and only those", () => {
    for (const entry of ARCADE_GAMES) {
      if (entry.status === "coming-soon") expect(entry.href).toBeNull();
      else expect(entry.href).toBeTruthy();
    }
  });
});

describe("toArcadeWallet", () => {
  const profile = (over: Partial<PlayerProfile>) => over as PlayerProfile;

  it("floors a negative or non-finite balance at zero", () => {
    expect(toArcadeWallet(profile({ goldBalance: -50 })).goldBalance).toBe(0);
    expect(toArcadeWallet(profile({ goldBalance: Number.NaN })).goldBalance).toBe(0);
  });
});

describe("arcadeBlockedReason", () => {
  it("blocks a game the balance cannot cover, unless Gold is unlimited", () => {
    const duel = game({ status: "live", entryCost: 1000 });
    expect(arcadeBlockedReason(duel, { goldBalance: 999, unlimitedGold: false })).toBe("insufficient-gold");
    expect(arcadeBlockedReason(duel, { goldBalance: 1000, unlimitedGold: false })).toBeNull();
    expect(arcadeBlockedReason(duel, { goldBalance: 0, unlimitedGold: true })).toBeNull();
    expect(arcadeBlockedReason(game({ status: "retired" }), { goldBalance: 5000, unlimitedGold: true })).toBe("retired");
  });
});

describe("playRailGames", () => {
  const live = (id: string, kind: ArcadeGame["kind"], over: Partial<ArcadeGame> = {}) =>
    game({ id: id as ArcadeGame["id"], name: id, kind, status: "live", href: `/games/${id}`, entryCost: 0, ...over });

  it("features the first duel and keeps it out of the cards", () => {
    const result = playRailGames([live("a", "wager"), live("chess", "duel"), live("b", "duel")]);
    expect(result.featuredDuel?.name).toBe("chess");
    expect(result.cards.map((entry) => entry.name)).not.toContain("chess");
  });

  it("mixes two solo games to every duel so the rail shows both kinds", () => {
    const games = [
      live("w1", "wager"), live("w2", "wager"), live("w3", "wager"), live("w4", "wager"),
      live("d0", "duel"), live("d1", "duel"), live("d2", "duel"),
    ];
    expect(playRailGames(games).cards.map((entry) => entry.name)).toEqual(["w1", "w2", "d1", "w3", "w4", "d2"]);
  });

  it("drops rows that are not live or have no href", () => {
    const games = [
      live("ok", "wager"),
      live("soon", "wager", { status: "coming-soon" }),
      live("gone", "duel", { status: "retired" }),
      live("nohref", "wager", { href: null }),
    ];
    const result = playRailGames(games);
    expect(result.cards.map((entry) => entry.name)).toEqual(["ok"]);
    expect(result.total).toBe(1);
  });

  it("caps the rail but still counts every openable game", () => {
    const games = Array.from({ length: 14 }, (_, i) => live(`w${i}`, "wager"));
    const result = playRailGames(games);
    expect(result.cards).toHaveLength(10);
    expect(result.total).toBe(14);
  });
});
