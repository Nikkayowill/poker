import "server-only";
import { randomInt as cryptoRandomInt } from "crypto";
import {
  answerBrainStreakRound,
  brainStreakPayout,
  resignBrainStreakAttempt,
  startBrainStreakAttempt,
  tickBrainStreakAttempt,
  toBrainStreakSnapshot,
  type BrainStreakAttempt,
  type BrainStreakGame,
  type BrainStreakSnapshot,
} from "@/lib/arcade/brain-streak";
import { BRAIN_STREAK_CONFIGS } from "@/lib/arcade/brain-streak-rounds";
import { createSoloWagerService } from "./solo-wager-service";

const randomInt = (max: number) => cryptoRandomInt(0, max);

/** Sequence Recall, Quick Math Sprint, Pattern Predictor and Trivia Blitz. */
export function createBrainStreakService(game: BrainStreakGame) {
  const config = BRAIN_STREAK_CONFIGS[game];
  const service = createSoloWagerService<BrainStreakAttempt, BrainStreakSnapshot>({
    game,
    ledgerReason: `brain_${game}_wager`,
    payoutLog: `brain-streak.${game}`,
    openLog: `brain-streak.${game}`,
    limitName: game.replace(/-/g, " "),
    notStarted: "Start a run first.",
    movedOn: "That run moved on.",
    unplayable: "That run could not be played.",
    parseTier: () => null,
    deal: (_tier, wager, now) => startBrainStreakAttempt(game, config, wager, randomInt, now),
    tick: tickBrainStreakAttempt,
    expiryPays: true,
    resign: resignBrainStreakAttempt,
    payout: brainStreakPayout,
    snapshot: toBrainStreakSnapshot,
  });

  return {
    ...service,
    answer: (token: string, input: { version: number; given: string }, now = new Date()) =>
      service.move(
        token,
        input.version,
        now,
        (state) => answerBrainStreakRound(state, config, input.given, randomInt, now).attempt,
      ),
  };
}
