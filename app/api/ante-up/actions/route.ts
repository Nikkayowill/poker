import { z } from "zod";
import { SUDOKU_CELLS, SUDOKU_SIZE } from "@/lib/arcade/puzzles/sudoku";
import { fillSudoku, sudokuService } from "@/lib/server/ante-up-service";
import { soloActionRoute, versionSchema } from "@/lib/server/solo-wager-routes";

export const runtime = "nodejs";

export const POST = soloActionRoute({
  key: "ante-up",
  service: sudokuService,
  move: z.object({
    action: z.literal("fill"),
    version: versionSchema,
    index: z.number().int().min(0).max(SUDOKU_CELLS - 1),
    value: z.number().int().min(0).max(SUDOKU_SIZE),
  }),
  badMove: "Send a cell and a digit.",
  play: fillSudoku,
});
