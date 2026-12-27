import { z } from "zod";
import { MIN_ANTE_UP_WAGER } from "@/lib/arcade/ante-up-stakes";
import { SUDOKU_DIFFICULTIES } from "@/lib/arcade/puzzles/sudoku";
import { sudokuService } from "@/lib/server/ante-up-service";
import { soloLobbyRoutes, wagerSchema } from "@/lib/server/solo-wager-routes";

export const runtime = "nodejs";

const routes = soloLobbyRoutes({
  key: "ante-up",
  service: sudokuService,
  start: wagerSchema.extend({ difficulty: z.enum(SUDOKU_DIFFICULTIES) }),
  badStart: `Pick a difficulty, and wager 0 or at least ${MIN_ANTE_UP_WAGER.toLocaleString()}.`,
  open: (token, { difficulty, wager }) => sudokuService.open(token, difficulty, wager),
});
export const GET = routes.GET;
export const POST = routes.POST;
