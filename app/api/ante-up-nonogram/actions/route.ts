import { z } from "zod";
import { NONOGRAM_MAX_CELLS } from "@/lib/arcade/puzzles/nonogram";
import { nonogramService, playNonogram } from "@/lib/server/ante-up-nonogram-service";
import { soloActionRoute, versionSchema } from "@/lib/server/solo-wager-routes";

export const runtime = "nodejs";

const index = z.number().int().min(0).max(NONOGRAM_MAX_CELLS - 1);
const mark = z.enum(["fill", "cross", "clear"]);

export const POST = soloActionRoute({
  key: "ante-up-nonogram",
  service: nonogramService,
  perMinute: 900,
  move: z.discriminatedUnion("action", [
    z.object({ action: z.literal("mark"), version: versionSchema, index, mark }),
    z.object({
      action: z.literal("stroke"),
      version: versionSchema,
      indexes: z.array(index).min(1).max(NONOGRAM_MAX_CELLS),
      mark,
    }),
    z.object({ action: z.literal("undo"), version: versionSchema }),
    z.object({ action: z.literal("hint"), version: versionSchema }),
  ]),
  badMove: "Send a square.",
  play: playNonogram,
});
