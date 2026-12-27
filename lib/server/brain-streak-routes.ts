import "server-only";
import { z } from "zod";
import { MIN_ANTE_UP_WAGER } from "@/lib/arcade/ante-up-stakes";
import type { BrainStreakGame } from "@/lib/arcade/brain-streak";
import { createBrainStreakService } from "./brain-streak-service";
import { soloActionRoute, soloLobbyRoutes, versionSchema, wagerSchema } from "./solo-wager-routes";

export function brainStreakLobbyRoutes(game: BrainStreakGame) {
  const service = createBrainStreakService(game);
  return soloLobbyRoutes({
    key: `brain-${game}`,
    service,
    start: wagerSchema,
    badStart: `Wager 0 or at least ${MIN_ANTE_UP_WAGER.toLocaleString()}.`,
    open: (token, { wager }) => service.open(token, null, wager),
  });
}

export function brainStreakActionRoute(game: BrainStreakGame, maxAnswerLength = 200) {
  const service = createBrainStreakService(game);
  return soloActionRoute({
    key: `brain-${game}`,
    service,
    move: z.object({
      action: z.literal("answer"),
      version: versionSchema,
      given: z.string().min(1).max(maxAnswerLength),
    }),
    badMove: "Send an answer.",
    play: service.answer,
    banBlocksResign: true,
  });
}
