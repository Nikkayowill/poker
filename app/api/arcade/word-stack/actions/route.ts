import { z } from "zod";
import { playWordStackGuess, toWordStackErrorResponse } from "@/lib/server/word-stack-service";
import { dailyGuessRoute, puzzleDaySchema } from "@/lib/server/daily-puzzle-routes";
import { versionSchema } from "@/lib/server/solo-wager-routes";

export const runtime = "nodejs";

export const POST = dailyGuessRoute({
  key: "arcade:word-stack",
  guess: z.object({
    day: puzzleDaySchema,
    version: versionSchema,
    guess: z.string().trim().min(1).max(16),
  }),
  badGuess: "A guess is five letters.",
  play: playWordStackGuess,
  toErrorResponse: toWordStackErrorResponse,
});
