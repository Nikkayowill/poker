import "server-only";
import { randomInt } from "crypto";
import { NextResponse } from "next/server";
import { pickDaily } from "@/lib/arcade/puzzles/daily";
import { CONNECTIONS_PUZZLES } from "@/lib/arcade/puzzles/connections-puzzles";
import { dealWagerBoard } from "@/lib/arcade/puzzles/connections-wager-groups";
import {
  connectionsGuessProblem,
  startConnectionsRound,
  submitConnectionsGuess,
  toConnectionsSnapshot,
  type ConnectionsPuzzle,
  type ConnectionsRound,
  type ConnectionsSnapshot,
} from "@/lib/arcade/puzzles/connections";
import {
  MIN_ANTE_UP_WAGER,
  anteUpConnectionsPayout,
  connectionsDailyBonusMultiplier,
  connectionsStakeRules,
} from "@/lib/arcade/ante-up-connections";
import type { WagerLadder } from "@/lib/arcade/ante-up-ladder";
import { ArcadeRequestError, toArcadeErrorResponse } from "./arcade-request";
import { dailyWagerPuzzle } from "./daily-wager-puzzle";

/**
 * The groups never leave the server except through toConnectionsSnapshot. A wrong guess reports "one away" or
 * nothing: naming which word was wrong would give the solution away.
 */

export const CONNECTIONS_GAME = "connections";

export interface StoredConnectionsRound extends ConnectionsRound {
  wager: number;
  wagerLadder?: WagerLadder;
}

type Reason = "repeat" | "rolled-over" | "stale";

export class ConnectionsRequestError extends ArcadeRequestError<ConnectionsSnapshot, Reason> {
  readonly name = "ConnectionsRequestError";
}

const puzzle = dailyWagerPuzzle<
  StoredConnectionsRound,
  ConnectionsSnapshot,
  ConnectionsPuzzle,
  string[],
  Reason
>({
  game: CONNECTIONS_GAME,
  minWager: MIN_ANTE_UP_WAGER,
  noun: "board",
  RequestError: ConnectionsRequestError,
  daily: {
    compute: (day) => pickDaily(CONNECTIONS_PUZZLES, day, CONNECTIONS_GAME),
    fromRound: (round) => ({ groups: round.groups }),
  },
  deal(dailyBoard, wager) {
    // The stake band's rules are copied onto the round so a live round never changes.
    const { maxMistakes, ladder } = connectionsStakeRules(wager);
    const board = wager > 0 ? dealWagerBoard(randomInt) : dailyBoard;
    return {
      ...startConnectionsRound(board, randomInt, { maxMistakes }),
      wager,
      ...(wager > 0 ? { wagerLadder: ladder } : {}),
    };
  },
  toSnapshot: toConnectionsSnapshot,
  refuseGuess(round, selection) {
    const problem = connectionsGuessProblem(round, selection);
    if (problem === "finished") return { message: "That puzzle is already done.", status: 409 };
    if (problem === "repeat") return { message: "You have already tried that group.", status: 400, reason: "repeat" };
    if (problem) return { message: "Pick four words that are still on the board.", status: 400 };
    return null;
  },
  submit: submitConnectionsGuess,
  payout: (round) => anteUpConnectionsPayout({ wager: round.wager, puzzle: round, ladder: round.wagerLadder }),
  dailyBonusMultiplier: connectionsDailyBonusMultiplier,
});

export const readConnectionsPuzzle = puzzle.read;
export const startConnectionsPuzzle = puzzle.start;
export const listConnectionsArchive = puzzle.listArchive;

export function playConnectionsGuess(token: string, input: { day: string; version: number; selection: string[] }) {
  return puzzle.play(token, input, input.selection);
}

export function toConnectionsErrorResponse(error: unknown): NextResponse {
  return toArcadeErrorResponse(error, "That puzzle could not be played.");
}
