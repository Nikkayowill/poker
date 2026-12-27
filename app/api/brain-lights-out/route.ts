import { MIN_ANTE_UP_WAGER } from "@/lib/arcade/ante-up-stakes";
import { lightsOutService } from "@/lib/server/brain-lights-out-service";
import { soloLobbyRoutes, wagerSchema } from "@/lib/server/solo-wager-routes";

export const runtime = "nodejs";

const routes = soloLobbyRoutes({
  key: "brain-lights-out",
  service: lightsOutService,
  start: wagerSchema,
  badStart: `Wager 0 or at least ${MIN_ANTE_UP_WAGER.toLocaleString()}.`,
  open: (token, { wager }) => lightsOutService.open(token, null, wager),
});
export const GET = routes.GET;
export const POST = routes.POST;
