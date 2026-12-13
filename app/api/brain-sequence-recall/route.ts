import { sequenceRecallService } from "@/lib/server/brain-sequence-recall-service";
import { createBrainStreakLobbyRoutes } from "@/lib/server/brain-streak-routes";

export const runtime = "nodejs";

const routes = createBrainStreakLobbyRoutes("brain-sequence-recall", sequenceRecallService);
export const GET = routes.GET;
export const POST = routes.POST;
