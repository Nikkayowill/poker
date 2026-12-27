import { describe, expect, it } from "vitest";
import { CONNECTIONS_PUZZLES } from "./connections-puzzles";
import { CONNECTIONS_GROUP_SIZE, assertPlayablePuzzle, normalizeWord } from "./connections";
import { WORD_STACK_ANSWERS } from "./word-stack-answers";
import { WORD_STACK_ALLOWED_GUESSES, isAllowedWordStackGuess } from "./word-stack-dictionary";

// A bad row surfaces on one day only, for every player at once.
describe("WORD_STACK_ANSWERS", () => {
  it("is every answer a legal guess", () => {
    const orphans = WORD_STACK_ANSWERS.filter((word) => !isAllowedWordStackGuess(word));
    expect(orphans).toEqual([]);
  });

  it("has no duplicates", () => {
    expect(new Set(WORD_STACK_ANSWERS).size).toBe(WORD_STACK_ANSWERS.length);
  });

  it("runs long enough that a player will not see a repeat", () => {
    expect(WORD_STACK_ANSWERS.length).toBeGreaterThan(730);
  });
});

describe("WORD_STACK_ALLOWED_GUESSES", () => {
  it("is wide enough that real words are not rejected", () => {
    expect(WORD_STACK_ALLOWED_GUESSES.size).toBeGreaterThan(12_000);
  });

  it("rejects a non-word and normalizes what it is given", () => {
    expect(isAllowedWordStackGuess("zzzzz")).toBe(false);
    expect(isAllowedWordStackGuess("  SLATE ")).toBe(true);
  });
});

describe("CONNECTIONS_PUZZLES", () => {
  it("every set is playable", () => {
    CONNECTIONS_PUZZLES.forEach((puzzle, index) => {
      expect(() => assertPlayablePuzzle(puzzle), `puzzle ${index}`).not.toThrow();
    });
  });

  it("stores tiles already normalized, so the board is not shouting inconsistently", () => {
    CONNECTIONS_PUZZLES.forEach((puzzle, index) => {
      puzzle.groups.forEach((group) => {
        group.members.forEach((word) => {
          expect(word, `puzzle ${index}`).toBe(normalizeWord(word));
        });
      });
    });
  });

  it("has enough sets to be worth opening daily", () => {
    expect(CONNECTIONS_PUZZLES.length).toBeGreaterThanOrEqual(20);
    expect(CONNECTIONS_GROUP_SIZE).toBe(4);
  });

  it("has no two identical boards", () => {
    const boards = CONNECTIONS_PUZZLES.map((puzzle) =>
      puzzle.groups.flatMap((group) => group.members).sort().join("|"),
    );
    expect(new Set(boards).size).toBe(boards.length);
  });
});
