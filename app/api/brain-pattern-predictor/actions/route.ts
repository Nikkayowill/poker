import { patternPredictorService } from "@/lib/server/brain-pattern-predictor-service";
import { createBrainStreakActionRoute } from "@/lib/server/brain-streak-routes";

export const runtime = "nodejs";

const route = createBrainStreakActionRoute("brain-pattern-predictor", patternPredictorService);
export const POST = route.POST;
