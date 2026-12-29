import { randomUUID } from "crypto";
import { beforeEach, describe, expect, it } from "vitest";
import type { AnteUpAttempt } from "@/lib/arcade/ante-up";
import { ANTE_UP_BLOCKUDOKU_TIERS, type AnteUpBlockudokuAttempt } from "@/lib/arcade/ante-up-blockudoku";
import { MEMORY_RULES_BY_PRESSURE, type AnteUpMemoryAttempt } from "@/lib/arcade/ante-up-memory";
import { ANTE_UP_MINESWEEPER_TIERS, type AnteUpMinesweeperAttempt } from "@/lib/arcade/ante-up-minesweeper";
import { ANTE_UP_NONOGRAM_TIERS, type AnteUpNonogramAttempt } from "@/lib/arcade/ante-up-nonogram";
import { MIN_ANTE_UP_WAGER, type AnteUpGame } from "@/lib/arcade/ante-up-stakes";
import { ANTE_UP_WORD_FILL_IN_TIERS, type AnteUpWordFillInAttempt } from "@/lib/arcade/ante-up-word-fill-in";
import { ANTE_UP_TIERS } from "@/lib/arcade/ante-up";
import { toggleLightsOut, type BrainLightsOutAttempt } from "@/lib/arcade/brain-lights-out";
import type { BrainStreakAttempt } from "@/lib/arcade/brain-streak";
import type { BrainWordGuessAttempt } from "@/lib/arcade/brain-word-guess";
import { BLOCKUDOKU_SHAPES, GRID_CELLS, GRID_SIDE, type BlockudokuShape } from "@/lib/arcade/puzzles/blockudoku";
import { blockudokuService, placeBlockudoku } from "./ante-up-blockudoku-service";
import { flipMemory, memoryService } from "./ante-up-memory-service";
import { minesweeperService, playMinesweeper } from "./ante-up-minesweeper-service";
import { nonogramService, playNonogram } from "./ante-up-nonogram-service";
import { fillSudoku, sudokuService } from "./ante-up-service";
import {
  __resetAnteUpAttemptsForTest,
  advanceAnteUpAttempt,
  getActiveAnteUpAttempt,
  getAnteUpAttemptById,
} from "./ante-up-store";
import { playWordFillIn, wordFillInService } from "./ante-up-word-fill-in-service";
import { lightsOutService, tapLightsOut } from "./brain-lights-out-service";
import { createBrainStreakService } from "./brain-streak-service";
import { guessWordGuess, wordGuessService } from "./brain-word-guess-service";
import { adjustGold, ensureProfile } from "./profile-store";
import { getProgression } from "./progression-store";
import { SOLO_DAILY_WAGERED_LIMIT, SoloWagerError, createSoloWagerService } from "./solo-wager-service";

type Status = { status: string };
type Result = { attempt: { id: string; version: number; status: string; payout: number } };
interface Player {
  token: string;
  id: string;
}

const quickMath = createBrainStreakService("quick-math");

async function funded(gold = 50_000): Promise<Player> {
  const token = randomUUID();
  const profile = await ensureProfile(token);
  await adjustGold(profile.id, gold - profile.goldBalance);
  return { token, id: profile.id };
}

async function balance({ token }: Player): Promise<number> {
  return (await ensureProfile(token)).goldBalance;
}

async function live<TState extends Status>({ id }: Player, game: AnteUpGame) {
  const stored = await getActiveAnteUpAttempt<TState>(id, game);
  if (!stored) throw new Error("no active attempt");
  return stored;
}

async function rig<TState extends Status>(player: Player, game: AnteUpGame, edit: (state: TState) => TState) {
  const current = await live<TState>(player, game);
  const advanced = await advanceAnteUpAttempt(current, edit(current.state));
  if (!advanced) throw new Error("rig lost a race");
  return advanced.version;
}

async function playAll<T>(moves: readonly T[], version: number, play: (version: number, move: T) => Promise<Result>) {
  let result: Result | null = null;
  for (const move of moves) {
    result = await play(result?.attempt.version ?? version, move);
    if (result.attempt.status !== "active") return result;
  }
  throw new Error("played every move and nothing settled");
}

function shape(id: string): BlockudokuShape {
  return BLOCKUDOKU_SHAPES.find((entry) => entry.id === id)!;
}

function setBlockudoku(player: Player, board: Partial<AnteUpBlockudokuAttempt["board"]>) {
  return rig<AnteUpBlockudokuAttempt>(player, "blockudoku", (state) => ({
    ...state,
    board: { ...state.board, ...board },
  }));
}

const singles = [shape("single"), shape("single"), shape("single")];

async function winSudoku(player: Player) {
  const { state, version } = await live<AnteUpAttempt>(player, "sudoku");
  const empty = state.sudoku.puzzle.flatMap((given, index) => (given === 0 ? [index] : []));
  return playAll(empty, version, (at, index) =>
    fillSudoku(player.token, { version: at, index, value: state.sudoku.solution[index] }),
  );
}

async function winBlockudoku(player: Player) {
  const version = await setBlockudoku(player, {
    inventory: singles,
    score: ANTE_UP_BLOCKUDOKU_TIERS.casual.targetScore - 1,
  });
  return placeBlockudoku(player.token, { version, slot: 0, row: 4, col: 4 });
}

async function winMinesweeper(player: Player) {
  const { id, version } = await live<AnteUpMinesweeperAttempt>(player, "minesweeper");
  let last: Result = await playMinesweeper(player.token, { version, action: "reveal", index: 40 });
  for (let index = 0; index < 81 && last.attempt.status === "active"; index += 1) {
    const { state } = (await getAnteUpAttemptById<AnteUpMinesweeperAttempt>(id))!;
    if (state.board.mines!.includes(index) || state.board.revealed.includes(index)) continue;
    last = await playMinesweeper(player.token, { version: last.attempt.version, action: "reveal", index });
  }
  return last;
}

async function nonogramSquares(player: Player) {
  const { state, version } = await live<AnteUpNonogramAttempt>(player, "nonogram");
  const cells = [...state.board.solution].map((cell, index) => ({ cell, index }));
  return {
    version,
    filled: cells.filter(({ cell }) => cell === "#").map(({ index }) => index),
    empty: cells.filter(({ cell }) => cell !== "#").map(({ index }) => index),
  };
}

async function winNonogram(player: Player) {
  const { version, filled } = await nonogramSquares(player);
  return playNonogram(player.token, { version, action: "stroke", indexes: filled, mark: "fill" });
}

async function winWordFillIn(player: Player) {
  const { attempt } = await wordFillInService.read(player.token);
  const { solution } = (await live<AnteUpWordFillInAttempt>(player, "word-fill-in")).state.round;
  const words = attempt!.board.slots.map((cells, slot) => ({ slot, word: cells.map((c) => solution[c]).join("") }));
  return playAll(words, attempt!.version, (version, move) =>
    playWordFillIn(player.token, { version, action: "place", ...move }),
  );
}

async function winMemory(player: Player) {
  const { state, version } = await live<AnteUpMemoryAttempt>(player, "memory-match");
  const { tiles } = state.board;
  const face = ({ rank, suit }: (typeof tiles)[number]) =>
    tiles.length > 26 ? `${rank}:${suit === "hearts" || suit === "diamonds"}` : rank;
  const order = tiles.map((_, index) => index).sort((a, b) => face(tiles[a]).localeCompare(face(tiles[b])));
  return playAll(order, version, (at, index) => flipMemory(player.token, { version: at, index }));
}

async function winLightsOut(player: Player) {
  const version = await rig<BrainLightsOutAttempt>(player, "lights-out", (state) => ({
    ...state,
    lights: toggleLightsOut(state.lights.map(() => false), 0),
  }));
  return tapLightsOut(player.token, { version, index: 0 });
}

async function winWordGuess(player: Player) {
  const { state, version } = await live<BrainWordGuessAttempt>(player, "word-guess");
  return playAll([...new Set(state.word)], version, (at, letter) =>
    guessWordGuess(player.token, { version: at, letter }),
  );
}

async function winQuickMath(player: Player) {
  await rig<BrainStreakAttempt>(player, "quick-math", (state) => ({ ...state, score: 20 }));
  return (await quickMath.resign(player.token)) as Result;
}

const GAMES = [
  { game: "sudoku", service: sudokuService, tier: "easy", win: winSudoku, multiple: ANTE_UP_TIERS.easy.multiplier },
  {
    game: "blockudoku",
    service: blockudokuService,
    tier: "casual",
    win: winBlockudoku,
    multiple: ANTE_UP_BLOCKUDOKU_TIERS.casual.multiplier,
  },
  {
    game: "minesweeper",
    service: minesweeperService,
    tier: "beginner",
    win: winMinesweeper,
    multiple: ANTE_UP_MINESWEEPER_TIERS.beginner.multiplier,
  },
  {
    game: "nonogram",
    service: nonogramService,
    tier: "easy",
    win: winNonogram,
    multiple: ANTE_UP_NONOGRAM_TIERS.easy.multiplier,
  },
  {
    game: "word-fill-in",
    service: wordFillInService,
    tier: "quick",
    win: winWordFillIn,
    multiple: ANTE_UP_WORD_FILL_IN_TIERS.quick.multiplier,
  },
  { game: "memory-match", service: memoryService, tier: null, win: winMemory, multiple: 2 },
  { game: "lights-out", service: lightsOutService, tier: null, win: winLightsOut, multiple: 3 },
  { game: "word-guess", service: wordGuessService, tier: null, win: winWordGuess, multiple: 3 },
  { game: "quick-math", service: quickMath, tier: null, win: winQuickMath, multiple: 3 },
] as const;

beforeEach(() => {
  __resetAnteUpAttemptsForTest();
});

describe.each(GAMES)("$game", ({ game, service, tier, win, multiple }) => {
  const isOpen = async (player: Player) => (await getActiveAnteUpAttempt(player.id, game)) !== null;

  it("debits the wager once, as a ledgered row, and nothing for a free attempt", async () => {
    const player = await funded(10_000);
    const { profile } = await service.open(player.token, tier, 1_000);
    expect(profile.goldBalance).toBe(9_000);
    expect(await balance(player)).toBe(9_000);
    const rows = [...(globalThis.__riverGoldLedger ?? new Map())].filter(([, row]) => row.profileId === player.id);
    expect(rows).toHaveLength(1);
    expect(rows[0][0]).toMatch(/_wager:.+:debit$/);
    expect(rows[0][1].amount).toBe(-1_000);

    const free = await funded(10_000);
    await service.open(free.token, tier, 0);
    expect(await balance(free)).toBe(10_000);
  });

  it("refuses a bad wager without touching the wallet", async () => {
    const player = await funded(600);
    for (const wager of [MIN_ANTE_UP_WAGER - 1, 550.5, -1, 5_000]) {
      await expect(service.open(player.token, tier, wager)).rejects.toMatchObject({ status: 400 });
    }
    expect(await balance(player)).toBe(600);
    expect(await isOpen(player)).toBe(false);
  });

  it("refuses a second attempt while one is live, and refunds its wager", async () => {
    const player = await funded(20_000);
    await service.open(player.token, tier, 1_000);
    await expect(service.open(player.token, tier, 1_000)).rejects.toMatchObject({ status: 409 });
    expect(await balance(player)).toBe(19_000);
  });

  it("credits a win's exact payout once, and frees the slot", async () => {
    const player = await funded(10_000);
    await service.open(player.token, tier, 1_000);
    const { attempt } = await win(player);
    expect(attempt.status).toBe("won");
    expect(attempt.payout).toBe(Math.round(1_000 * multiple));
    const paid = [...(globalThis.__riverGoldLedger ?? new Map())].filter(
      ([key, row]) => row.profileId === player.id && /_payout:.+:credit$/.test(key),
    );
    expect(paid.map(([, row]) => row.amount)).toEqual([attempt.payout]);

    const after = await balance(player);
    expect(after).toBeGreaterThanOrEqual(9_000 + attempt.payout);
    expect(after).toBeLessThan(9_000 + attempt.payout * 2);
    expect(await isOpen(player)).toBe(false);
    expect((await service.resign(player.token)).attempt).toBeNull();
    expect(await balance(player)).toBe(after);
  });

  it("pays a free win nothing", async () => {
    const player = await funded(10_000);
    await service.open(player.token, tier, 0);
    expect((await win(player)).attempt).toMatchObject({ status: "won", payout: 0 });
    expect(await balance(player)).toBe(10_000);
  });

  it("keeps the wager on a resignation, and lets the next attempt open", async () => {
    const player = await funded(10_000);
    await service.open(player.token, tier, 1_000);
    expect((await service.resign(player.token)).attempt?.status).toBe("lost");
    expect(await balance(player)).toBe(9_000);
    expect((await service.read(player.token)).attempt).toBeNull();
    await expect(service.open(player.token, tier, 1_000)).resolves.toBeDefined();
  });

  it("caps wagered attempts per day, but never free ones", async () => {
    const player = await funded(1_000_000);
    for (let round = 0; round < SOLO_DAILY_WAGERED_LIMIT; round += 1) {
      await service.open(player.token, tier, MIN_ANTE_UP_WAGER);
      await service.resign(player.token);
    }
    await expect(service.open(player.token, tier, MIN_ANTE_UP_WAGER)).rejects.toMatchObject({ status: 429 });
    await expect(service.open(player.token, tier, 0)).resolves.toBeDefined();
  });
});

describe.each([
  { game: "sudoku", service: sudokuService, easy: "easy", open: "medium" },
  { game: "blockudoku", service: blockudokuService, easy: "casual", open: "standard" },
  { game: "minesweeper", service: minesweeperService, easy: "beginner", open: "intermediate" },
  { game: "nonogram", service: nonogramService, easy: "easy", open: "medium" },
  { game: "word-fill-in", service: wordFillInService, easy: "quick", open: "marathon" },
] as const)("$game difficulty", ({ service, easy, open }) => {
  it("refuses an unknown difficulty, and one too easy for the stake, before debiting", async () => {
    const player = await funded(100_000);
    await expect(service.open(player.token, "impossible", 1_000)).rejects.toMatchObject({ status: 400 });
    await expect(service.open(player.token, easy, 10_000)).rejects.toThrow(/or harder/);
    expect(await balance(player)).toBe(100_000);
    await expect(service.open(player.token, easy, 9_999)).resolves.toBeDefined();
    await service.resign(player.token);
    await expect(service.open(player.token, open, 10_000)).resolves.toBeDefined();
  });
});

describe("the shared contract", () => {
  it("refunds the wager when the deal itself fails", async () => {
    const broken = createSoloWagerService<{ status: string; wager: number }, null>({
      game: "sudoku",
      ledgerReason: "test_wager",
      payoutLog: "test",
      openLog: "test",
      limitName: "Test",
      notStarted: "",
      movedOn: "",
      unplayable: "",
      parseTier: () => null,
      deal: () => {
        throw new Error("no board");
      },
      resign: (state) => state,
      payout: () => 0,
      snapshot: () => null,
    });
    const player = await funded(10_000);
    await expect(broken.open(player.token, null, 1_000)).rejects.toThrow("no board");
    expect(await balance(player)).toBe(10_000);
  });

  it("pays once when the winning move is sent twice at the same moment", async () => {
    const player = await funded(10_000);
    await blockudokuService.open(player.token, "casual", 1_000);
    const target = ANTE_UP_BLOCKUDOKU_TIERS.casual.targetScore;
    const version = await setBlockudoku(player, { inventory: singles, score: target - 1 });
    const move = () => placeBlockudoku(player.token, { version, slot: 0, row: 4, col: 4 });
    const settled = await Promise.allSettled([move(), move()]);
    expect(settled.map(({ status }) => status).sort()).toEqual(["fulfilled", "rejected"]);
    const payout = Math.round(1_000 * ANTE_UP_BLOCKUDOKU_TIERS.casual.multiplier);
    expect(await balance(player)).toBeLessThan(9_000 + payout * 2);
  });

  it("refuses a stale move with the true board, and any move when nothing is open", async () => {
    const player = await funded();
    const place = (version: number, row: number) =>
      placeBlockudoku(player.token, { version, slot: 0, row, col: row });
    await expect(place(1, 0)).rejects.toMatchObject({ status: 404 });
    await blockudokuService.open(player.token, "casual", 1_000);
    const version = await setBlockudoku(player, { inventory: singles });
    await place(version, 0);
    await expect(place(version, 1)).rejects.toMatchObject({
      status: 409,
      round: { version: version + 1, status: "active" },
    });
  });

  it("settles an expired attempt on a read or a move, and pays nothing", async () => {
    const late = new Date(Date.now() + ANTE_UP_BLOCKUDOKU_TIERS.casual.timeLimitMs + 60_000);
    for (const settle of ["read", "move"] as const) {
      const player = await funded(10_000);
      const { attempt } = await blockudokuService.open(player.token, "casual", 1_000);
      const version = await setBlockudoku(player, { inventory: singles });
      const first = await placeBlockudoku(player.token, { version, slot: 0, row: 0, col: 0 });
      if (settle === "read") {
        expect((await blockudokuService.read(player.token, late)).attempt?.status).toBe("timed-out");
      } else {
        const move = { version: first.attempt.version, slot: 1, row: 8, col: 8 };
        await expect(placeBlockudoku(player.token, move, late)).rejects.toThrow("Time's up.");
      }
      const stored = await getAnteUpAttemptById<AnteUpBlockudokuAttempt>(attempt.id);
      expect(stored?.state.status).toBe("timed-out");
      expect(await balance(player)).toBe(9_000);
    }
  });

  it("pays a sprint its score when the clock runs out, even on a late answer", async () => {
    const player = await funded(10_000);
    const { attempt } = await quickMath.open(player.token, null, 1_000);
    const version = await rig<BrainStreakAttempt>(player, "quick-math", (state) => ({ ...state, score: 10 }));
    const late = new Date(Date.parse(attempt.expiresAt!) + 1_000);
    const result = await quickMath.answer(player.token, { version, given: "0" }, late);
    expect(result.attempt).toMatchObject({ status: "won", payout: 1_300 });
    expect(await balance(player)).toBeGreaterThanOrEqual(10_300);
  });

  it("records wins and losses for rank, and nothing for free play", async () => {
    const winner = await funded();
    await memoryService.open(winner.token, null, 1_000);
    const { attempt } = await winMemory(winner);
    expect((await getProgression(winner.id)).soloEarnings).toMatchObject({
      wins: 1,
      losses: 0,
      totalStaked: 1_000,
      totalPaidOut: attempt.payout,
      net: attempt.payout - 1_000,
    });

    const loser = await funded();
    await memoryService.open(loser.token, null, 1_000);
    await memoryService.resign(loser.token);
    const lost = await getProgression(loser.id);
    expect(lost.soloEarnings).toMatchObject({ wins: 0, losses: 1, totalPaidOut: 0, net: -1_000 });
    expect(lost.points).toBe(0);

    const free = await funded();
    await memoryService.open(free.token, null, 0);
    await memoryService.resign(free.token);
    expect((await getProgression(free.id)).soloEarnings).toMatchObject({ wins: 0, losses: 0, totalStaked: 0 });
  });
});

describe("what a live attempt hides", () => {
  it("keeps the answer back until the attempt is over", async () => {
    const player = await funded();
    const sudoku = await sudokuService.open(player.token, "easy", 0);
    expect(JSON.stringify(sudoku.attempt)).not.toContain("solution");

    const nonogram = await nonogramService.open(player.token, "easy", 0);
    expect(nonogram.attempt.board).toMatchObject({ solution: null, title: null });
    const { solution } = (await live<AnteUpNonogramAttempt>(player, "nonogram")).state.board;
    expect(JSON.stringify(nonogram.attempt)).not.toContain(solution);
    const { attempt: done } = await nonogramService.resign(player.token);
    expect(done?.board.solution).toBe(solution);
    expect(done?.board.title).toBeTruthy();

    const words = await wordFillInService.open(player.token, "quick", 0);
    expect(words.attempt.board.solution).toBeNull();

    const guess = await wordGuessService.open(player.token, null, 0);
    expect(JSON.stringify(guess.attempt)).not.toContain(
      (await live<BrainWordGuessAttempt>(player, "word-guess")).state.word,
    );

    const blocks = await blockudokuService.open(player.token, "casual", 0);
    expect(JSON.stringify(blocks.attempt)).not.toContain("rngState");

    const { attempt } = await minesweeperService.open(player.token, "expert", 0);
    const opened = await playMinesweeper(player.token, { version: attempt.version, action: "reveal", index: 40 });
    const { mines } = (await live<AnteUpMinesweeperAttempt>(player, "minesweeper")).state.board;
    for (const mine of mines!) expect(opened.attempt.board.cells[mine]).toBe(-1);
  });
});

describe("moves", () => {
  it("saves a wrong sudoku digit as a mistake even though it is refused", async () => {
    const player = await funded();
    await sudokuService.open(player.token, "easy", 0);
    const { state, version } = await live<AnteUpAttempt>(player, "sudoku");
    const index = state.sudoku.puzzle.indexOf(0);
    const wrong = (state.sudoku.solution[index] % 9) + 1;
    await expect(fillSudoku(player.token, { version, index, value: wrong })).rejects.toMatchObject({
      status: 409,
      message: "Not that one.",
      round: { version: version + 1 },
    });
  });

  it("jams a blockudoku board into a loss, and refuses a piece that does not fit", async () => {
    const player = await funded(10_000);
    await blockudokuService.open(player.token, "casual", 1_000);
    const checkerboard = Array.from(
      { length: GRID_CELLS },
      (_, index) => (Math.floor(index / GRID_SIDE) + (index % GRID_SIDE)) % 2,
    );
    const version = await setBlockudoku(player, {
      board: checkerboard,
      inventory: [shape("single"), shape("tetromino-o"), null],
    });
    const place = (slot: number, row: number, col: number) =>
      placeBlockudoku(player.token, { version, slot, row, col });
    await expect(place(0, 0, 1)).rejects.toThrow("does not fit");
    await expect(place(1, 0, 8)).rejects.toThrow("hang off");
    expect((await place(0, 0, 0)).attempt).toMatchObject({ status: "lost", payout: 0 });
    expect(await balance(player)).toBe(9_000);
  });

  it("loses a minesweeper wager on a mine, and flags without laying any", async () => {
    const player = await funded(10_000);
    const { attempt } = await minesweeperService.open(player.token, "expert", 1_000);
    const play = (version: number, action: "flag" | "reveal", index: number) =>
      playMinesweeper(player.token, { version, action, index });
    const flagged = await play(attempt.version, "flag", 5);
    expect(flagged.attempt.board.flags).toContain(5);
    expect((await live<AnteUpMinesweeperAttempt>(player, "minesweeper")).state.board.mines).toBeNull();

    const opened = await play(flagged.attempt.version, "reveal", 40);
    const mine = (await live<AnteUpMinesweeperAttempt>(player, "minesweeper")).state.board.mines!.find((m) => m !== 5)!;
    expect((await play(opened.attempt.version, "reveal", mine)).attempt.status).toBe("lost");
    expect(await balance(player)).toBe(9_000);
  });

  it("loses a memory wager at the turn cap", async () => {
    const player = await funded(10_000);
    await memoryService.open(player.token, null, 1_000);
    const { state, version } = await live<AnteUpMemoryAttempt>(player, "memory-match");
    const { tiles } = state.board;
    const ranks = [...new Set(tiles.map(({ rank }) => rank))].map((rank) => tiles.findIndex((t) => t.rank === rank));
    const flips = Array.from({ length: 100 }, (_, step) => ranks[step % ranks.length]);
    const { attempt } = await playAll(flips, version, (at, index) => flipMemory(player.token, { version: at, index }));
    expect(attempt).toMatchObject({ status: "lost", turns: MEMORY_RULES_BY_PRESSURE[0].maxTurns, payout: 0 });
    expect(await balance(player)).toBe(9_000);
  });

  it("places and clears a fill-in word, and refuses one that is not listed", async () => {
    const player = await funded();
    const { attempt } = await wordFillInService.open(player.token, "quick", 0);
    const [cells] = attempt.board.slots;
    const { solution } = (await live<AnteUpWordFillInAttempt>(player, "word-fill-in")).state.round;
    const place = (word: string) =>
      playWordFillIn(player.token, { version: attempt.version, action: "place", slot: 0, word });
    await expect(place("QQQQ")).rejects.toMatchObject({ status: 409, round: { version: attempt.version } });
    const placed = await place(cells.map((cell) => solution[cell]).join(""));
    expect(placed.attempt.board.guesses[cells[0]]).toBe(solution[cells[0]]);
    const { version } = placed.attempt;
    const cleared = await playWordFillIn(player.token, { version, action: "clear", slot: 0 });
    expect(cleared.attempt.board.guesses[cells[0]]).toBe("_");
  });
});

describe("nonogram moves", () => {
  async function opened(wager = 0) {
    const player = await funded(10_000);
    await nonogramService.open(player.token, "easy", wager);
    return { player, ...(await nonogramSquares(player)) };
  }
  const stroke = (player: Player, version: number, indexes: number[], mark: "fill" | "cross" | "clear" = "fill") =>
    playNonogram(player.token, { version, action: "stroke", indexes, mark });

  it("charges one mistake for a drag that ran past the end of a run", async () => {
    const { player, version, empty } = await opened();
    expect((await stroke(player, version, empty.slice(0, 3))).attempt.board.mistakes).toBe(1);
  });

  it("burns no version for a stroke that changes nothing", async () => {
    const { player, version } = await opened();
    expect((await stroke(player, version, [0, 1, 2], "clear")).attempt.version).toBe(version);
    expect((await live(player, "nonogram")).version).toBe(version);
  });

  it("marks a square once, then refuses to change it", async () => {
    const { player, version, filled } = await opened();
    const mark = (at: number, value: "fill" | "cross") =>
      playNonogram(player.token, { version: at, action: "mark", index: filled[0], mark: value });
    const { attempt } = await mark(version, "fill");
    expect(attempt.board.marks[filled[0]]).toBe("#");
    await expect(mark(attempt.version, "cross")).rejects.toThrow("already settled");
  });

  it("undoes a stroke of crosses, and refuses when there is nothing to undo", async () => {
    const { player, version, empty } = await opened();
    const undo = (at: number) => playNonogram(player.token, { version: at, action: "undo" });
    await expect(undo(version)).rejects.toThrow("nothing to undo");
    const crossed = await stroke(player, version, empty.slice(0, 3), "cross");
    expect(crossed.attempt.board.marks).toContain("x");
    const undone = await undo(crossed.attempt.version);
    expect(undone.attempt.board.marks).not.toContain("x");
    expect(undone.attempt.board.canUndo).toBe(false);
  });

  it("charges a hint a mistake, and still pays a board the hint finished", async () => {
    const { player, version, filled } = await opened(1_000);
    const nearly = await stroke(player, version, filled.slice(0, -1));
    const { attempt } = await playNonogram(player.token, { version: nearly.attempt.version, action: "hint" });
    expect(attempt).toMatchObject({ status: "won", board: { mistakes: 1, hints: 1 } });
    expect(await balance(player)).toBeGreaterThanOrEqual(9_000 + attempt.payout);
  });

  it("refuses the hint that would spend the last mistake, and loses on that mistake", async () => {
    const { player, version, empty } = await opened(1_000);
    const limit = (await live<AnteUpNonogramAttempt>(player, "nonogram")).state.board.mistakeLimit;
    let at = version;
    for (const index of empty.slice(0, limit - 1)) at = (await stroke(player, at, [index])).attempt.version;
    await expect(playNonogram(player.token, { version: at, action: "hint" })).rejects.toMatchObject({ status: 409 });
    expect((await stroke(player, at, [empty[limit - 1]])).attempt).toMatchObject({ status: "lost", payout: 0 });
    expect(await balance(player)).toBe(9_000);
  });

  it("turns auto-cross off from a 100k stake, whatever was asked for", async () => {
    const player = await funded(5_000_000);
    const open = async (tier: string, wager: number, autoCross?: boolean) => {
      const { attempt } = await nonogramService.open(player.token, tier, wager, undefined, { autoCross });
      await nonogramService.resign(player.token);
      return attempt.board.autoCross;
    };
    expect(await open("easy", 0)).toBe(true);
    expect(await open("easy", 0, false)).toBe(false);
    expect(await open("medium", 99_999, true)).toBe(true);
    expect(await open("hard", 100_000, true)).toBe(false);
  });
});

describe("million-Gold boards", () => {
  it("deals the hardest memory and blockudoku boards and pays them from their own terms", async () => {
    const player = await funded(5_000_000);
    const { attempt } = await memoryService.open(player.token, null, 1_000_000);
    expect(attempt).toMatchObject({ pairs: 15, columns: 6, maxTurns: 34 });
    expect((await winMemory(player)).attempt).toMatchObject({ status: "won", payout: 3_500_000 });

    await blockudokuService.open(player.token, "hardcore", 1_000_000);
    expect((await live<AnteUpBlockudokuAttempt>(player, "blockudoku")).state.board.pieceSet).toBe("master");
  });
});

it("refusals are SoloWagerErrors, which the routes turn into their own status", async () => {
  await expect(memoryService.open(randomUUID(), null, 1)).rejects.toBeInstanceOf(SoloWagerError);
});
