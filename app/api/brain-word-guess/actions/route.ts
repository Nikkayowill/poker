import { z } from "zod";
import { guessWordGuess, wordGuessService } from "@/lib/server/brain-word-guess-service";
import { soloActionRoute, versionSchema } from "@/lib/server/solo-wager-routes";

export const runtime = "nodejs";

export const POST = soloActionRoute({
  key: "brain-word-guess",
  service: wordGuessService,
  move: z.object({
    action: z.literal("guess"),
    version: versionSchema,
    letter: z.string().length(1),
  }),
  badMove: "Guess a letter.",
  play: guessWordGuess,
});
