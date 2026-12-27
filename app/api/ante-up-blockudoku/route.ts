import { z } from "zod";
import { MIN_ANTE_UP_WAGER } from "@/lib/arcade/ante-up-stakes";
import { blockudokuService } from "@/lib/server/ante-up-blockudoku-service";
import { soloLobbyRoutes, wagerSchema } from "@/lib/server/solo-wager-routes";

export const runtime = "nodejs";

const routes = soloLobbyRoutes({
  key: "ante-up-blockudoku",
  service: blockudokuService,
  start: wagerSchema.extend({ difficulty: z.string().min(1).max(20) }),
  badStart: `Pick a difficulty, and wager 0 or at least ${MIN_ANTE_UP_WAGER.toLocaleString()}.`,
  open: (token, { difficulty, wager }) => blockudokuService.open(token, difficulty, wager),
});
export const GET = routes.GET;
export const POST = routes.POST;
