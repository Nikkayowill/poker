import { describe, expect, it } from "vitest";
import { CONNECTIONS_BOARD_COLUMNS, alignSelectionInline, selectionKey } from "./board-order";

const BOARD = [
  "LION", "TIGER", "LEOPARD", "JAGUAR",
  "HEART", "SPADE", "CLUB", "DIAMOND",
  "CARD", "POOL", "LOAN", "SHARK",
  "MUSTANG", "BEETLE", "COBRA", "VIPER",
];

const noShuffle = (max: number) => max - 1;

function counter() {
  let calls = 0;
  return (max: number) => (calls++ * 7) % max;
}

describe("alignSelectionInline", () => {
  it("seats the selection on the top row", () => {
    const selection = ["POOL", "CARD", "COBRA", "HEART"];
    const next = alignSelectionInline(BOARD, selection, counter());
    expect(next.slice(0, CONNECTIONS_BOARD_COLUMNS)).toEqual(selection);
  });

  it("keeps the player's tap order rather than board order", () => {
    const next = alignSelectionInline(BOARD, ["VIPER", "LION"], noShuffle);
    expect(next.slice(0, 2)).toEqual(["VIPER", "LION"]);
  });

  it("seats a partial selection contiguously, still on the top row", () => {
    const next = alignSelectionInline(BOARD, ["CLUB", "LOAN"], counter());
    expect(next.slice(0, 2)).toEqual(["CLUB", "LOAN"]);
    expect(next).toHaveLength(BOARD.length);
  });

  it("ignores a word that is no longer on the board", () => {
    const shrunk = BOARD.slice(0, 12);
    const next = alignSelectionInline(shrunk, ["MUSTANG", "CARD"], counter());
    expect(next[0]).toBe("CARD");
    expect([...next].sort()).toEqual([...shrunk].sort());
  });

  it("never seats one tile twice if the selection repeats a word", () => {
    const next = alignSelectionInline(BOARD, ["CARD", "CARD", "POOL"], counter());
    expect(next.slice(0, 2)).toEqual(["CARD", "POOL"]);
    expect([...next].sort()).toEqual([...BOARD].sort());
  });
});

describe("selectionKey", () => {
  it("is the same selection whatever order the tiles were tapped in", () => {
    expect(selectionKey(["LION", "TIGER"])).toBe(selectionKey(["TIGER", "LION"]));
  });
});
