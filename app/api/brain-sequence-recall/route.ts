import { brainStreakLobbyRoutes } from "@/lib/server/brain-streak-routes";

export const runtime = "nodejs";

const routes = brainStreakLobbyRoutes("sequence-recall");
export const GET = routes.GET;
export const POST = routes.POST;
