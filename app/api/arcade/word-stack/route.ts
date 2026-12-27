import { dailyLobbyRoutes } from "@/lib/server/daily-puzzle-routes";
import { readWordStackPuzzle, startWordStackPuzzle, toWordStackErrorResponse } from "@/lib/server/word-stack-service";

export const runtime = "nodejs";

const routes = dailyLobbyRoutes({
  key: "arcade:word-stack",
  read: readWordStackPuzzle,
  start: startWordStackPuzzle,
  toErrorResponse: toWordStackErrorResponse,
});
export const GET = routes.GET;
export const POST = routes.POST;
