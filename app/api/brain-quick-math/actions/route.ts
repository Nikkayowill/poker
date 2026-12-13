import { quickMathService } from "@/lib/server/brain-quick-math-service";
import { createBrainStreakActionRoute } from "@/lib/server/brain-streak-routes";

export const runtime = "nodejs";

const route = createBrainStreakActionRoute("brain-quick-math", quickMathService);
export const POST = route.POST;
