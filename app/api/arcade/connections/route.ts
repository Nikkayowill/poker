import { dailyLobbyRoutes } from "@/lib/server/daily-puzzle-routes";
import { readConnectionsPuzzle, startConnectionsPuzzle, toConnectionsErrorResponse } from "@/lib/server/connections-service";

export const runtime = "nodejs";

const routes = dailyLobbyRoutes({
  key: "arcade:connections",
  read: readConnectionsPuzzle,
  start: startConnectionsPuzzle,
  toErrorResponse: toConnectionsErrorResponse,
});
export const GET = routes.GET;
export const POST = routes.POST;
