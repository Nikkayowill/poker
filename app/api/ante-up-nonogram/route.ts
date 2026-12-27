import { z } from "zod";
import { MIN_ANTE_UP_WAGER } from "@/lib/arcade/ante-up-stakes";
import { nonogramService } from "@/lib/server/ante-up-nonogram-service";
import { soloLobbyRoutes, wagerSchema } from "@/lib/server/solo-wager-routes";

export const runtime = "nodejs";

const routes = soloLobbyRoutes({
  key: "ante-up-nonogram",
  service: nonogramService,
  start: wagerSchema.extend({ difficulty: z.string().min(1).max(20), autoCross: z.boolean().optional() }),
  badStart: `Pick a size, and wager 0 or at least ${MIN_ANTE_UP_WAGER.toLocaleString()}.`,
  open: (token, { difficulty, wager, autoCross }) =>
    nonogramService.open(token, difficulty, wager, undefined, { autoCross }),
});
export const GET = routes.GET;
export const POST = routes.POST;
