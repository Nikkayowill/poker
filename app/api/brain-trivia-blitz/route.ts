import { triviaBlitzService } from "@/lib/server/brain-trivia-blitz-service";
import { createBrainStreakLobbyRoutes } from "@/lib/server/brain-streak-routes";

export const runtime = "nodejs";

const routes = createBrainStreakLobbyRoutes("brain-trivia-blitz", triviaBlitzService);
export const GET = routes.GET;
export const POST = routes.POST;
