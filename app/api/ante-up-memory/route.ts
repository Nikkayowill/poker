import { MIN_ANTE_UP_WAGER } from "@/lib/arcade/ante-up-stakes";
import { memoryService } from "@/lib/server/ante-up-memory-service";
import { soloLobbyRoutes, wagerSchema } from "@/lib/server/solo-wager-routes";

export const runtime = "nodejs";

const routes = soloLobbyRoutes({
  key: "ante-up-memory",
  service: memoryService,
  start: wagerSchema,
  badStart: `Wager 0 or at least ${MIN_ANTE_UP_WAGER.toLocaleString()}.`,
  open: (token, { wager }) => memoryService.open(token, null, wager),
});
export const GET = routes.GET;
export const POST = routes.POST;
