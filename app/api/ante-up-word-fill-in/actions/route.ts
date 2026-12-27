import { z } from "zod";
import { playWordFillIn, wordFillInService } from "@/lib/server/ante-up-word-fill-in-service";
import { soloActionRoute, versionSchema } from "@/lib/server/solo-wager-routes";

export const runtime = "nodejs";

const slot = z.number().int().min(0).max(31);

export const POST = soloActionRoute({
  key: "ante-up-word-fill-in",
  service: wordFillInService,
  perMinute: 300,
  move: z.discriminatedUnion("action", [
    z.object({
      action: z.literal("place"),
      version: versionSchema,
      slot,
      word: z.string().regex(/^[A-Za-z]{3,9}$/),
    }),
    z.object({ action: z.literal("clear"), version: versionSchema, slot }),
  ]),
  badMove: "Send a slot and a word.",
  play: playWordFillIn,
});
