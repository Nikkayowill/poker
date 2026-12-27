import { z } from "zod";
import { CONNECTIONS_GROUP_SIZE } from "@/lib/arcade/puzzles/connections";
import { playConnectionsGuess, toConnectionsErrorResponse } from "@/lib/server/connections-service";
import { dailyGuessRoute, puzzleDaySchema } from "@/lib/server/daily-puzzle-routes";
import { versionSchema } from "@/lib/server/solo-wager-routes";

export const runtime = "nodejs";

export const POST = dailyGuessRoute({
  key: "arcade:connections",
  guess: z.object({
    day: puzzleDaySchema,
    version: versionSchema,
    selection: z.array(z.string().trim().min(1).max(24)).length(CONNECTIONS_GROUP_SIZE),
  }),
  badGuess: "Pick four words.",
  play: playConnectionsGuess,
  toErrorResponse: toConnectionsErrorResponse,
});
