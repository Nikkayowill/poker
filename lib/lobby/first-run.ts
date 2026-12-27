/** The hub's first-run strip: its steps, and when the app stops showing them. */

import { ARCADE_GAMES, arcadeFloorSummary } from "@/lib/arcade/games";

export const FREE_TO_PLAY_COUNT = arcadeFloorSummary(ARCADE_GAMES).free;

export const ARCADE_GAME_COUNT = ARCADE_GAMES.filter((game) => game.status === "live").length;

export type FirstRunAction =
  | { kind: "seat" }
  | { kind: "link"; href: string };

export interface FirstRunStep {
  id: string;
  body: string;
  actionLabel: string;
  action: FirstRunAction;
  /** The secondary button's label: always the way onward, never a dead "dismiss". */
  nextLabel: string;
}

export const FIRST_RUN_STEPS: readonly FirstRunStep[] = [
  {
    id: "seat",
    body: "Take a seat at a 1,000 Gold table. Your first hand is dealt in about ten seconds.",
    actionLabel: "Deal me in",
    action: { kind: "seat" },
    nextLabel: "Show me around",
  },
  {
    id: "arcade",
    body: `${ARCADE_GAME_COUNT} more games are on this screen under Ante Up: brain games and head-to-head duels.`,
    actionLabel: "Play Sudoku",
    action: { kind: "link", href: "/games/sudoku" },
    nextLabel: "Next",
  },
  {
    id: "free",
    body: `${FREE_TO_PLAY_COUNT} of them are free to play and never touch your Gold. Word Stack and Connections are a fresh puzzle for everyone each day, resetting at midnight UTC.`,
    actionLabel: "Play today's Word Stack",
    action: { kind: "link", href: "/games/word-stack" },
    nextLabel: "Got it",
  },
];

export const FIRST_RUN_STORAGE_KEY = "stackchips:first-run-done";

export const FIRST_RUN_DONE = "done";

export function isFirstRunRetired(stored: string | null): boolean {
  return stored === FIRST_RUN_DONE;
}

export function shouldShowFirstRun(stored: string | null, isRegistered: boolean): boolean {
  return !isRegistered && !isFirstRunRetired(stored);
}

export function nextFirstRunStep(index: number, total = FIRST_RUN_STEPS.length): number | null {
  if (!Number.isInteger(index) || index < 0) return total > 0 ? 0 : null;
  const next = index + 1;
  return next >= total ? null : next;
}

/** "1 of 3", the counter the strip prints. One-based, because it is read by a human. */
export function firstRunProgressLabel(index: number, total = FIRST_RUN_STEPS.length): string {
  const clamped = Math.min(Math.max(index, 0), Math.max(total - 1, 0));
  return `${clamped + 1} of ${total}`;
}
