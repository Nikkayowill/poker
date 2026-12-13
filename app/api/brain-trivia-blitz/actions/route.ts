import { triviaBlitzService } from "@/lib/server/brain-trivia-blitz-service";
import { createBrainStreakActionRoute } from "@/lib/server/brain-streak-routes";

export const runtime = "nodejs";

const route = createBrainStreakActionRoute("brain-trivia-blitz", triviaBlitzService);
export const POST = route.POST;
