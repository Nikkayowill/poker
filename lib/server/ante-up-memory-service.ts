import "server-only";
import { randomInt } from "crypto";
import {
  anteUpMemoryFlipProblem,
  anteUpMemoryPayout,
  flipAnteUpMemoryTile,
  resignAnteUpMemory,
  startAnteUpMemory,
  toAnteUpMemorySnapshot,
  type AnteUpMemoryAttempt,
  type AnteUpMemorySnapshot,
} from "@/lib/arcade/ante-up-memory";
import { createSoloWagerService } from "./solo-wager-service";

export const memoryService = createSoloWagerService<AnteUpMemoryAttempt, AnteUpMemorySnapshot>({
  game: "memory-match",
  ledgerReason: "ante_up_memory_wager",
  payoutLog: "ante-up-memory",
  openLog: "ante_up_memory",
  limitName: "Ante Up",
  notStarted: "Start an attempt first.",
  movedOn: "That board moved on.",
  unplayable: "That attempt could not be played.",
  parseTier: () => null,
  deal: (_tier, wager, now) => startAnteUpMemory(randomInt, wager, now),
  resign: resignAnteUpMemory,
  payout: anteUpMemoryPayout,
  snapshot: toAnteUpMemorySnapshot,
});

export async function flipMemory(token: string, input: { version: number; index: number }, now = new Date()) {
  return memoryService.move(token, input.version, now, (state) => {
    const problem = anteUpMemoryFlipProblem(state, input.index);
    if (problem) return problem === "finished" ? "This attempt is already over." : "That card is not face down.";
    return flipAnteUpMemoryTile(state, input.index, now);
  });
}
