import { describe, expect, it } from "vitest";
import { startConnectionsRound, submitConnectionsGuess, toConnectionsSnapshot, type ConnectionsPuzzle } from "./connections";
import { connectionsShareText, wordStackGrid, wordStackShareText } from "./share";
import { startWordStackRound, submitWordStackGuess, toWordStackSnapshot } from "./word-stack";

const meta = { day: "2026-08-05", puzzleNumber: 217, version: 1 };

function wordStack(answer: string, guesses: string[]) {
  return toWordStackSnapshot(guesses.reduce(submitWordStackGuess, startWordStackRound(answer)), meta);
}

const PUZZLE: ConnectionsPuzzle = {
  groups: [
    { level: 0, label: "Big cats", members: ["LION", "TIGER", "LEOPARD", "JAGUAR"] },
    { level: 1, label: "Card suits", members: ["HEART", "SPADE", "CLUB", "DIAMOND"] },
    { level: 2, label: "___ shark", members: ["CARD", "POOL", "LOAN", "TIGER SHARK"] },
    { level: 3, label: "Cars", members: ["MUSTANG", "BEETLE", "COBRA", "VIPER"] },
  ],
};

function connections(selections: string[][]) {
  return toConnectionsSnapshot(selections.reduce(submitConnectionsGuess, startConnectionsRound(PUZZLE, () => 0)), meta);
}

describe("wordStackShareText", () => {
  it("is a heading, a blank line and the grid", () => {
    expect(wordStackShareText(wordStack("crane", ["nacre", "crane"]))).toBe(
      ["StackChips Word Stack #217 2/6", "", "🟧🟧🟧🟧🟩", "🟩🟩🟩🟩🟩"].join("\n"),
    );
  });

  it("appends a link only when given one", () => {
    const solved = wordStack("crane", ["crane"]);
    expect(wordStackShareText(solved, "https://example.test")).toBe(`${wordStackShareText(solved)}\n\nhttps://example.test`);
  });

  it("never contains the answer or a guessed word", () => {
    const snapshot = wordStack("crane", ["slate", "crane"]);
    const text = wordStackShareText(snapshot) as string;
    expect(text).not.toContain("crane");
    expect(text).not.toContain("slate");
    expect(wordStackGrid(snapshot)).not.toMatch(/[a-z]/i);
  });

  it("refuses to build a share for a round still in progress", () => {
    expect(wordStackShareText(wordStack("crane", ["slate"]))).toBeNull();
  });
});

describe("connectionsShareText", () => {
  it("is a heading, a blank line and the grid", () => {
    const snapshot = connections([
      ["LION", "TIGER", "LEOPARD", "JAGUAR"],
      ["HEART", "SPADE", "CLUB", "DIAMOND"],
      ["CARD", "POOL", "LOAN", "TIGER SHARK"],
      ["MUSTANG", "BEETLE", "COBRA", "VIPER"],
    ]);
    expect(connectionsShareText(snapshot)).toBe(
      ["StackChips Connections #217", "", "🟨🟨🟨🟨", "🟩🟩🟩🟩", "🟦🟦🟦🟦", "🟪🟪🟪🟪"].join("\n"),
    );
  });

  it("names no word from the board", () => {
    const snapshot = connections([
      ["LION", "TIGER", "LEOPARD", "JAGUAR"],
      ["HEART", "SPADE", "CLUB", "DIAMOND"],
      ["CARD", "POOL", "LOAN", "TIGER SHARK"],
      ["MUSTANG", "BEETLE", "COBRA", "VIPER"],
    ]);
    const text = connectionsShareText(snapshot) as string;
    ["LION", "HEART", "MUSTANG", "Big cats", "Cars"].forEach((secret) => {
      expect(text).not.toContain(secret);
    });
  });

  it("refuses to build a share for a round still in progress", () => {
    expect(connectionsShareText(connections([["LION", "TIGER", "LEOPARD", "JAGUAR"]]))).toBeNull();
  });
});
