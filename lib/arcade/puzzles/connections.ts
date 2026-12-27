import type { RandomInt } from "@/lib/game/deck";

export type ConnectionsLevel = 0 | 1 | 2 | 3;

export const CONNECTIONS_LEVELS: readonly ConnectionsLevel[] = [0, 1, 2, 3];
export const CONNECTIONS_GROUP_SIZE = 4;
export const CONNECTIONS_MAX_MISTAKES = 4;

export interface ConnectionsGroup {
  level: ConnectionsLevel;
  label: string;
  members: string[];
}

export interface ConnectionsPuzzle {
  groups: ConnectionsGroup[];
}

export type ConnectionsVerdict = "correct" | "one-away" | "wrong";

export type ConnectionsStatus = "active" | "won" | "lost";

export interface ConnectionsRound {
  groups: ConnectionsGroup[];
  order: string[];
  solvedLevels: ConnectionsLevel[];
  attempts: string[][];
  mistakes: number;
  status: ConnectionsStatus;
  lastVerdict: ConnectionsVerdict | null;
  /** Absent on rounds stored before stakes lowered it. */
  maxMistakes?: number;
}

export function connectionsMistakesAllowed(round: Pick<ConnectionsRound, "maxMistakes">): number {
  return round.maxMistakes ?? CONNECTIONS_MAX_MISTAKES;
}

export type ConnectionsGuessProblem = "finished" | "size" | "unknown-word" | "solved-word" | "repeat";

export function normalizeWord(word: string): string {
  return word.trim().toUpperCase();
}

export function assertPlayablePuzzle(puzzle: ConnectionsPuzzle): void {
  const levels = puzzle.groups.map((group) => group.level).sort();
  if (puzzle.groups.length !== CONNECTIONS_LEVELS.length || levels.join() !== CONNECTIONS_LEVELS.join()) {
    throw new Error("A Connections puzzle needs exactly one group per level 0-3.");
  }
  const words = puzzle.groups.flatMap((group) => group.members.map(normalizeWord));
  if (puzzle.groups.some((group) => group.members.length !== CONNECTIONS_GROUP_SIZE)) {
    throw new Error("Every Connections group needs exactly four words.");
  }
  if (new Set(words).size !== words.length) {
    throw new Error("A word appears in more than one group.");
  }
}

function levelIndex(round: ConnectionsRound): Map<string, ConnectionsLevel> {
  const index = new Map<string, ConnectionsLevel>();
  round.groups.forEach((group) => {
    group.members.forEach((member) => index.set(normalizeWord(member), group.level));
  });
  return index;
}

export function remainingWords(round: ConnectionsRound): string[] {
  const index = levelIndex(round);
  const solved = new Set(round.solvedLevels);
  return round.order.filter((word) => {
    const level = index.get(word);
    return level !== undefined && !solved.has(level);
  });
}

export function connectionsGuessProblem(
  round: ConnectionsRound,
  selection: string[],
): ConnectionsGuessProblem | null {
  if (round.status !== "active") return "finished";

  const words = selection.map(normalizeWord);
  if (words.length !== CONNECTIONS_GROUP_SIZE || new Set(words).size !== CONNECTIONS_GROUP_SIZE) {
    return "size";
  }

  const index = levelIndex(round);
  if (words.some((word) => !index.has(word))) return "unknown-word";

  const solved = new Set(round.solvedLevels);
  if (words.some((word) => solved.has(index.get(word) as ConnectionsLevel))) return "solved-word";

  const key = [...words].sort().join("|");
  if (round.attempts.some((attempt) => [...attempt].sort().join("|") === key)) return "repeat";

  return null;
}

export function startConnectionsRound(
  puzzle: ConnectionsPuzzle,
  randomInt: RandomInt,
  options: { maxMistakes?: number } = {},
): ConnectionsRound {
  assertPlayablePuzzle(puzzle);
  const groups = puzzle.groups.map((group) => ({
    ...group,
    members: group.members.map(normalizeWord),
  }));

  const order = groups.flatMap((group) => group.members);
  for (let index = order.length - 1; index > 0; index -= 1) {
    const swapWith = randomInt(index + 1);
    [order[index], order[swapWith]] = [order[swapWith], order[index]];
  }

  return {
    groups,
    order,
    solvedLevels: [],
    attempts: [],
    mistakes: 0,
    status: "active",
    lastVerdict: null,
    ...(options.maxMistakes !== undefined ? { maxMistakes: options.maxMistakes } : {}),
  };
}

export function submitConnectionsGuess(round: ConnectionsRound, selection: string[]): ConnectionsRound {
  if (connectionsGuessProblem(round, selection)) return round;

  const words = selection.map(normalizeWord);
  const index = levelIndex(round);
  const levels = words.map((word) => index.get(word) as ConnectionsLevel);
  const attempts = [...round.attempts, words];

  const distinct = new Set(levels);
  if (distinct.size === 1) {
    const solvedLevels = [...round.solvedLevels, levels[0]];
    const won = solvedLevels.length === CONNECTIONS_LEVELS.length;
    return {
      ...round,
      attempts,
      solvedLevels,
      status: won ? "won" : "active",
      lastVerdict: "correct",
    };
  }

  const counts = new Map<ConnectionsLevel, number>();
  levels.forEach((level) => counts.set(level, (counts.get(level) ?? 0) + 1));
  // Say that one word is off, never which one.
  const oneAway = [...counts.values()].includes(CONNECTIONS_GROUP_SIZE - 1);

  const mistakes = round.mistakes + 1;
  return {
    ...round,
    attempts,
    mistakes,
    status: mistakes >= connectionsMistakesAllowed(round) ? "lost" : "active",
    lastVerdict: oneAway ? "one-away" : "wrong",
  };
}

export function connectionsGuessRows(round: ConnectionsRound): ConnectionsLevel[][] {
  const index = levelIndex(round);
  return round.attempts.map((attempt) =>
    attempt.map((word) => index.get(word) as ConnectionsLevel),
  );
}

export interface ConnectionsGroupView extends ConnectionsGroup {
  solved: boolean;
}

export interface ConnectionsSnapshot {
  day: string;
  puzzleNumber: number;
  version: number;
  words: string[];
  revealed: ConnectionsGroupView[];
  mistakes: number;
  mistakesAllowed: number;
  guessCount: number;
  lastVerdict: ConnectionsVerdict | null;
  status: ConnectionsStatus;
  guessRows: ConnectionsLevel[][] | null;
  groupSize: number;
}

/** What the client may see: unsolved groups stay out until the round is over. */
export function toConnectionsSnapshot(
  round: ConnectionsRound,
  meta: { day: string; puzzleNumber: number; version: number },
): ConnectionsSnapshot {
  const byLevel = new Map(round.groups.map((group) => [group.level, group]));
  const revealed: ConnectionsGroupView[] = round.solvedLevels.map((level) => ({
    ...(byLevel.get(level) as ConnectionsGroup),
    solved: true,
  }));
  if (round.status !== "active") {
    const solved = new Set(round.solvedLevels);
    CONNECTIONS_LEVELS.filter((level) => !solved.has(level)).forEach((level) => {
      revealed.push({ ...(byLevel.get(level) as ConnectionsGroup), solved: false });
    });
  }

  return {
    day: meta.day,
    puzzleNumber: meta.puzzleNumber,
    version: meta.version,
    words: remainingWords(round),
    revealed,
    mistakes: round.mistakes,
    mistakesAllowed: connectionsMistakesAllowed(round),
    guessCount: round.attempts.length,
    lastVerdict: round.lastVerdict,
    status: round.status,
    guessRows: round.status === "active" ? null : connectionsGuessRows(round),
    groupSize: CONNECTIONS_GROUP_SIZE,
  };
}
