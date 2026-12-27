import { describe, expect, it } from "vitest";
import {
  WORD_STACK_MAX_GUESSES,
  scoreWordStackGuess,
  startWordStackRound,
  submitWordStackGuess,
  toWordStackSnapshot,
  wordStackGuessProblem,
  wordStackKeyboardState,
  type WordStackRound,
} from "./word-stack";

function tiles(shorthand: string) {
  return shorthand.split("").map((letter) => {
    if (letter === "c") return "correct";
    if (letter === "p") return "present";
    return "absent";
  });
}

function play(answer: string, guesses: string[]): WordStackRound {
  return guesses.reduce(submitWordStackGuess, startWordStackRound(answer));
}

describe("scoreWordStackGuess", () => {
  describe("duplicate letters", () => {
    it("does not report a letter more often than the answer contains it", () => {
      expect(scoreWordStackGuess("eerie", "abbey")).toEqual(tiles("paaaa"));
    });

    it("gives greens first claim on the letter pool", () => {
      expect(scoreWordStackGuess("eerie", "geese")).toEqual(tiles("pcaac"));
    });

    it("pays a doubled letter twice when the answer really has two", () => {
      expect(scoreWordStackGuess("llama", "allot")).toEqual(tiles("pcpaa"));
    });

    it("greys the earlier copies when a green has claimed the only one", () => {
      expect(scoreWordStackGuess("eerie", "crane")).toEqual(tiles("aapac"));
    });
  });
});

describe("wordStackGuessProblem", () => {
  it("rejects a guess after the round is over", () => {
    expect(wordStackGuessProblem(play("crane", ["crane"]), "slate")).toBe("finished");
  });
});

describe("submitWordStackGuess", () => {
  it("wins on the answer", () => {
    expect(play("crane", ["slate", "crane"]).status).toBe("won");
  });

  it("loses after six wrong guesses, not five", () => {
    const wrong = ["slate", "brick", "pound", "fudge", "vinyl"];
    expect(play("crane", wrong).status).toBe("active");
    expect(play("crane", [...wrong, "mirth"]).status).toBe("lost");
    expect(WORD_STACK_MAX_GUESSES).toBe(6);
  });

  it("is inert on a guess it cannot accept, rather than throwing", () => {
    const round = startWordStackRound("crane");
    expect(submitWordStackGuess(round, "nope")).toBe(round);
    const finished = play("crane", ["crane"]);
    expect(submitWordStackGuess(finished, "slate")).toBe(finished);
  });
});

describe("wordStackKeyboardState", () => {
  it("keeps the strongest thing known about each letter", () => {
    const round = play("crane", ["eerie", "crane"]);
    expect(wordStackKeyboardState(round).e).toBe("correct");
  });

  it("does not downgrade a known letter to absent", () => {
    const round = play("abbey", ["eerie"]);
    expect(wordStackKeyboardState(round).e).toBe("present");
    expect(wordStackKeyboardState(round).r).toBe("absent");
  });
});

describe("toWordStackSnapshot", () => {
  const meta = { day: "2026-08-05", puzzleNumber: 217, version: 1 };

  it("withholds the answer while the round is live", () => {
    const snapshot = toWordStackSnapshot(play("crane", ["slate"]), meta);
    expect(snapshot.answer).toBeNull();
    expect(JSON.stringify(snapshot)).not.toContain("crane");
  });

  it("reveals the answer once the round is over", () => {
    expect(toWordStackSnapshot(play("crane", ["crane"]), meta).answer).toBe("crane");
    const lost = play("crane", ["slate", "brick", "pound", "fudge", "vinyl", "mirth"]);
    expect(toWordStackSnapshot(lost, meta).answer).toBe("crane");
  });
});

describe("guess rules", () => {
  it("accept any word, even one that drops a revealed hint, including on rows stored with the old hard-mode flag", () => {
    const opened = submitWordStackGuess(startWordStackRound("crane"), "slate");
    const legacy = { ...opened, hardMode: true } as WordStackRound;
    expect(wordStackGuessProblem(legacy, "brine")).toBeNull();
    expect(submitWordStackGuess(legacy, "brine").guesses).toEqual(["slate", "brine"]);
  });

  it("carry the harder-word tier into the snapshot, and none for the daily word", () => {
    const meta = { day: "2026-09-25", puzzleNumber: 1, version: 1 };
    expect(toWordStackSnapshot(startWordStackRound("crane"), meta).wordTier).toBeNull();
    expect(toWordStackSnapshot({ ...startWordStackRound("crane"), wordTier: 3 }, meta).wordTier).toBe(3);
  });
});
