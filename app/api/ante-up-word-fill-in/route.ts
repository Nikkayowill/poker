import { z } from "zod";
import { MIN_ANTE_UP_WAGER } from "@/lib/arcade/ante-up-stakes";
import { wordFillInService } from "@/lib/server/ante-up-word-fill-in-service";
import { soloLobbyRoutes, wagerSchema } from "@/lib/server/solo-wager-routes";

export const runtime = "nodejs";

const routes = soloLobbyRoutes({
  key: "ante-up-word-fill-in",
  service: wordFillInService,
  start: wagerSchema.extend({ tier: z.string().min(1).max(20) }),
  badStart: `Pick a clock, and wager 0 or at least ${MIN_ANTE_UP_WAGER.toLocaleString()}.`,
  open: (token, { tier, wager }) => wordFillInService.open(token, tier, wager),
});
export const GET = routes.GET;
export const POST = routes.POST;
