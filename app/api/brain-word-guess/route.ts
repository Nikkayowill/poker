import { MIN_ANTE_UP_WAGER } from "@/lib/arcade/ante-up-stakes";
import { wordGuessService } from "@/lib/server/brain-word-guess-service";
import { soloLobbyRoutes, wagerSchema } from "@/lib/server/solo-wager-routes";

export const runtime = "nodejs";

const routes = soloLobbyRoutes({
  key: "brain-word-guess",
  service: wordGuessService,
  start: wagerSchema,
  badStart: `Wager 0 or at least ${MIN_ANTE_UP_WAGER.toLocaleString()}.`,
  open: (token, { wager }) => wordGuessService.open(token, null, wager),
});
export const GET = routes.GET;
export const POST = routes.POST;
