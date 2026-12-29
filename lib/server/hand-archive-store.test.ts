import { randomUUID } from "crypto";
import { beforeEach, describe, expect, it } from "vitest";
import { createGame } from "@/lib/game/engine";
import type { Card, GameState } from "@/lib/game/types";
import { __archivedHandCountForTest, __readArchivedHandForTest, archiveCompletedHand } from "./hand-archive-store";
import { ensureProfile } from "./profile-store";

const ACE: Card = { rank: "A", suit: "spades" };
const KING: Card = { rank: "K", suit: "spades" };
const SEVEN: Card = { rank: "7", suit: "hearts" };
const DEUCE: Card = { rank: "2", suit: "clubs" };

async function twoHandedHand(options: {
  heroToken: string;
  villainToken: string;
  street: GameState["street"];
  villainStatus: "active" | "folded";
  heroWins?: number;
}) {
  const state = createGame(options.heroToken);
  state.id = randomUUID();
  state.handNumber = 1;
  state.street = options.street;
  state.status = "complete";
  state.community = options.street === "showdown" ? [ACE, KING, SEVEN, DEUCE, { rank: "9", suit: "diamonds" }] : [];
  state.pot = 1000;

  const hero = state.seats[0];
  hero.isHuman = true;
  hero.ownerToken = options.heroToken;
  hero.name = "Hero";
  hero.holeCards = [ACE, KING];
  hero.committed = 500;
  hero.status = "active";

  const villain = state.seats[1];
  villain.isHuman = true;
  villain.ownerToken = options.villainToken;
  villain.name = "Villain";
  villain.holeCards = [SEVEN, DEUCE];
  villain.committed = 500;
  villain.status = options.villainStatus;

  for (const seat of state.seats.slice(2)) {
    seat.holeCards = [];
    seat.status = "out";
    seat.ownerToken = null;
    seat.isHuman = false;
  }

  state.winners = [{
    seatId: hero.id,
    name: hero.name,
    amount: options.heroWins ?? 1000,
    hand: "Two pair",
    bestFive: null,
  }];

  await archiveCompletedHand(state);
  return state;
}

describe("archiveCompletedHand", () => {
  let heroToken: string;
  let villainToken: string;
  let heroId: string;

  beforeEach(async () => {
    heroToken = randomUUID();
    villainToken = randomUUID();
    heroId = (await ensureProfile(heroToken)).id;
  });

  it("records the hand for everyone who was dealt into it", async () => {
    const state = await twoHandedHand({ heroToken, villainToken, street: "showdown", villainStatus: "active" });

    const archive = __readArchivedHandForTest(state.id, 1);
    expect(archive?.hand.pot).toBe(1000);
    expect(archive?.hand.reachedShowdown).toBe(true);
    expect(archive?.players.map((player) => player.displayName).sort()).toEqual(["Hero", "Villain"]);
    expect(archive?.players.find((player) => player.displayName === "Hero")?.profileId).toBe(heroId);
  });

  it("marks cards as shown only when the table actually saw them", async () => {
    const shown = await twoHandedHand({ heroToken, villainToken, street: "showdown", villainStatus: "active" });
    const mucked = await twoHandedHand({ heroToken, villainToken, street: "river", villainStatus: "folded" });

    const villain = (gameId: string) =>
      __readArchivedHandForTest(gameId, 1)?.players.find((player) => player.displayName === "Villain");
    expect(villain(shown.id)?.cardsWereShown).toBe(true);
    expect(villain(mucked.id)?.cardsWereShown).toBe(false);
    expect(__readArchivedHandForTest(mucked.id, 1)?.hand.reachedShowdown).toBe(false);
  });

  it("is idempotent per hand, so a retry or a race writes one archive", async () => {
    const state = await twoHandedHand({ heroToken, villainToken, street: "showdown", villainStatus: "active" });

    await archiveCompletedHand(state);
    await archiveCompletedHand(state);

    expect(__archivedHandCountForTest(state.id)).toBe(1);
  });

  it("captures the board and result at completion, before the next deal overwrites them", async () => {
    const state = await twoHandedHand({ heroToken, villainToken, street: "showdown", villainStatus: "active" });

    state.handNumber = 2;
    state.community = [];
    state.winners = [];
    state.pot = 0;
    state.street = "preflop";

    const archive = __readArchivedHandForTest(state.id, 1);
    expect(archive?.hand.community).toHaveLength(5);
    expect(archive?.hand.pot).toBe(1000);
    expect(archive?.hand.winners[0]?.name).toBe("Hero");
  });
});
