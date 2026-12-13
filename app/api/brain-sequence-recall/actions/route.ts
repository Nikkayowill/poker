import { sequenceRecallService } from "@/lib/server/brain-sequence-recall-service";
import { createBrainStreakActionRoute } from "@/lib/server/brain-streak-routes";

export const runtime = "nodejs";

// A generous cap, not 200: the sequence grows by one entry every correct
// answer, so a long streak's answer string can run well past a short-answer
// game's length, and clipping a correct answer would wrongly end the run.
const route = createBrainStreakActionRoute("brain-sequence-recall", sequenceRecallService, 4000);
export const POST = route.POST;
