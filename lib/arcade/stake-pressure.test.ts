import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { ANTE_UP_GAMES, ANTE_UP_TIER_LADDERS, anteUpStakeProblem, tierForStake, tierLockedFrom } from "./ante-up-stakes";
import { stakePressure } from "./stake-pressure";

it("bands stakes at 10k, 100k and 1M", () => {
  expect([0, 9_999, 10_000, 99_999, 100_000, 999_999, 1_000_000].map(stakePressure)).toEqual([0, 0, 1, 1, 2, 2, 3]);
});

describe("anteUpStakeProblem", () => {
  it("pushes big stakes onto harder boards, but never limits the stake itself", () => {
    expect(anteUpStakeProblem("minesweeper", "beginner", 9_999)).toBeNull();
    expect(anteUpStakeProblem("minesweeper", "beginner", 250_000)).toMatch(/Expert or harder/);
    for (const game of ANTE_UP_GAMES) {
      expect(anteUpStakeProblem(game, ANTE_UP_TIER_LADDERS[game]?.tiers.at(-1) ?? null, 1_000_000_000)).toBeNull();
    }
  });

  it("has a database trigger that stopped capping wagers too", () => {
    const dir = path.join(process.cwd(), "supabase/migrations");
    const latest = readdirSync(dir)
      .sort()
      .map((name) => readFileSync(path.join(dir, name), "utf8").toLowerCase())
      .filter((sql) => sql.includes("function public.ante_up_attempts_enforce_wager_ceiling"))
      .at(-1);
    expect(latest).toBeDefined();
    expect(latest).not.toContain("raise exception");
  });
});

describe("picking a tier for a stake", () => {
  it("keeps a tier the stake allows and otherwise moves up to the easiest one it does", () => {
    expect(tierForStake("sudoku", "easy", 9_999)).toBe("easy");
    expect(tierForStake("sudoku", "easy", 10_000)).toBe("medium");
    expect(tierForStake("sudoku", "expert", 10_000)).toBe("expert");
    expect(tierForStake("blockudoku", "casual", 1_000_000)).toBe("hardcore");
  });

  it("names the stake that locks a tier, and none for the hardest", () => {
    expect(tierLockedFrom("nonogram", "easy")).toBe("10k");
    expect(tierLockedFrom("nonogram", "hard")).toBe("1M");
    expect(tierLockedFrom("nonogram", "master")).toBeNull();
  });
});
