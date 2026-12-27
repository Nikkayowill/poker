import { z } from "zod";
import { GRID_SIDE, INVENTORY_SIZE } from "@/lib/arcade/puzzles/blockudoku";
import { blockudokuService, placeBlockudoku } from "@/lib/server/ante-up-blockudoku-service";
import { soloActionRoute, versionSchema } from "@/lib/server/solo-wager-routes";

export const runtime = "nodejs";

export const POST = soloActionRoute({
  key: "ante-up-blockudoku",
  service: blockudokuService,
  move: z.object({
    action: z.literal("place"),
    version: versionSchema,
    slot: z.number().int().min(0).max(INVENTORY_SIZE - 1),
    row: z.number().int().min(0).max(GRID_SIDE - 1),
    col: z.number().int().min(0).max(GRID_SIDE - 1),
  }),
  badMove: "Send a piece and a square.",
  play: placeBlockudoku,
});
