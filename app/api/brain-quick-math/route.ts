import { quickMathService } from "@/lib/server/brain-quick-math-service";
import { createBrainStreakLobbyRoutes } from "@/lib/server/brain-streak-routes";

export const runtime = "nodejs";

const routes = createBrainStreakLobbyRoutes("brain-quick-math", quickMathService);
export const GET = routes.GET;
export const POST = routes.POST;
