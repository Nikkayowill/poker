import { z } from "zod";
import { MINESWEEPER_MAX_CELLS } from "@/lib/arcade/puzzles/minesweeper";
import { minesweeperService, playMinesweeper } from "@/lib/server/ante-up-minesweeper-service";
import { soloActionRoute, versionSchema } from "@/lib/server/solo-wager-routes";

export const runtime = "nodejs";

export const POST = soloActionRoute({
  key: "ante-up-minesweeper",
  service: minesweeperService,
  move: z.object({
    action: z.enum(["reveal", "flag", "chord"]),
    version: versionSchema,
    index: z.number().int().min(0).max(MINESWEEPER_MAX_CELLS - 1),
  }),
  badMove: "Send a square.",
  play: playMinesweeper,
});
