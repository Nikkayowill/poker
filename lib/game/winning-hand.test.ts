import { describe, expect, it } from "vitest";
import { compareScores, evaluateHand, evaluateHandDetailed } from "./evaluator";
import { applyPlayerAction, createGame } from "./engine";
import { cardKey, isWinningCard, winningCardKeys } from "./winning-cards";
import type { Card, GameState } from "./types";

const cards = (values: string): Card[] =>
  values.split(" ").map((value) => {
    const suits = { c: "clubs", d: "diamonds", h: "hearts", s: "spades" } as const;
    return {
      rank: value.slice(0, -1) as Card["rank"],
      suit: suits[value.at(-1) as keyof typeof suits],
    };
  });

const keysOf = (list: Card[]) => list.map(cardKey).sort();

describe("evaluateHandDetailed", () => {
  it("returns the five cards the score was actually made from", () => {
    const seven = cards("Ah Kh Qh Jh 10h 2c 3d");
    const best = evaluateHandDetailed(seven).cards;
    expect(best).toHaveLength(5);
    expect(keysOf(best)).toEqual(keysOf(cards("Ah Kh Qh Jh 10h")));
  });

  it("agrees with evaluateHand on every hand it is asked about", () => {
    const hands = [
      "Ah Ad Ac Ks Kd 2h 3h",
      "2c 3d 4h 5s 6c Kd Qh",
      "Ah Jh 8h 5h 2h Kd Qc",
      "As 2d 3h 4c 5s Kd Qc",
      "7c 7d 7h 2s 9c 9d 4h",
      "Ks Qd 9h 4c 2s 7d 3h",
    ];
    hands.forEach((hand) => {
      const seven = cards(hand);
      const reported = evaluateHand(seven);
      const five = evaluateHandDetailed(seven).cards;
      expect(five).toHaveLength(5);
      expect(compareScores(evaluateHand(five), reported)).toBe(0);
      five.forEach((card) => {
        expect(seven.some((candidate) => cardKey(candidate) === cardKey(card))).toBe(true);
      });
    });
  });

  it("names five distinct cards", () => {
    const best = evaluateHandDetailed(cards("Ah Ad Ac As Kd Kh Kc")).cards;
    expect(new Set(keysOf(best)).size).toBe(5);
  });

  it("refuses fewer than five cards rather than guessing", () => {
    expect(() => evaluateHandDetailed(cards("Ah Kh Qh Jh")).cards).toThrow(/five cards/);
  });
});

describe("winningCardKeys", () => {
  const winner = (bestFive: Card[] | null) => ({
    seatId: "seat-1",
    name: "Player",
    amount: 100,
    hand: "Flush",
    bestFive,
  });

  it("is null for a pot won without a showdown", () => {
    expect(winningCardKeys([winner(null)])).toBeNull();
  });

  it("merges every winner's cards on a split pot", () => {
    const keys = winningCardKeys([
      winner(cards("Ah Kh Qh Jh 10h")),
      winner(cards("Ah Kh Qh Jh 10s")),
    ]);
    expect(keys?.split(" ")).toHaveLength(6);
  });

  it("matches by exact card, never by a rank that merely reads alike", () => {
    // A "10" and a "0" would collide under a substring test; there is no rank
    // "0", but the check is exact so the class of bug cannot arise at all.
    const keys = winningCardKeys([winner(cards("10h 9h 8h 7h 6h"))]);
    expect(isWinningCard(keys, cards("10h")[0])).toBe(true);
    expect(isWinningCard(keys, cards("10s")[0])).toBe(false);
    expect(isWinningCard(keys, cards("9c")[0])).toBe(false);
  });
});

describe("what the engine publishes", () => {
  function foldEveryoneButOne(): GameState {
    const game = createGame("seat-0-token", "Hero");
    game.seats.forEach((seat, index) => {
      seat.isHuman = true;
      seat.ownerToken = `seat-${index}-token`;
      seat.personality = null;
    });
    for (let guard = 0; guard < 20 && game.status === "playing"; guard += 1) {
      const index = game.currentPlayer;
      if (index === null) break;
      applyPlayerAction(game, { type: "fold" }, game.seats[index].ownerToken!);
    }
    return game;
  }

  function checkedDownToShowdown(): GameState {
    const game = createGame("seat-0-token", "Hero");
    game.seats.forEach((seat, index) => {
      seat.isHuman = true;
      seat.ownerToken = `seat-${index}-token`;
      seat.personality = null;
    });
    for (let guard = 0; guard < 60 && game.status === "playing"; guard += 1) {
      const index = game.currentPlayer;
      if (index === null) break;
      const seat = game.seats[index];
      applyPlayerAction(
        game,
        seat.streetBet === game.currentBet ? { type: "check" } : { type: "call" },
        seat.ownerToken!,
      );
    }
    return game;
  }

  it("publishes the exact five cards that won a showdown", () => {
    const game = checkedDownToShowdown();
    expect(game.status).toBe("complete");
    expect(game.street).toBe("showdown");
    expect(game.community).toHaveLength(5);
    expect(game.winners.length).toBeGreaterThan(0);

    game.winners.forEach((winner) => {
      expect(winner.hand).not.toBe("Uncontested");
      expect(winner.bestFive).toHaveLength(5);

      const seat = game.seats.find((candidate) => candidate.id === winner.seatId)!;
      const available = [...seat.holeCards, ...game.community].map(cardKey);
      winner.bestFive!.forEach((card) => expect(available).toContain(cardKey(card)));
      expect(evaluateHand(winner.bestFive!).name).toBe(winner.hand);
    });
  });

  it("publishes no winning cards for an uncontested pot", () => {
    const finished = foldEveryoneButOne();

    expect(finished.status).toBe("complete");
    expect(finished.winners.length).toBeGreaterThan(0);
    expect(finished.winners.map((w) => w.hand)).toEqual(
      finished.winners.map(() => "Uncontested"),
    );
    finished.winners.forEach((w) => expect(w.bestFive).toBeNull());
  });
});
