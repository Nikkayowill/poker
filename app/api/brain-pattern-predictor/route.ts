import { patternPredictorService } from "@/lib/server/brain-pattern-predictor-service";
import { createBrainStreakLobbyRoutes } from "@/lib/server/brain-streak-routes";

export const runtime = "nodejs";

const routes = createBrainStreakLobbyRoutes("brain-pattern-predictor", patternPredictorService);
export const GET = routes.GET;
export const POST = routes.POST;
