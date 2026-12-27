import { brainStreakActionRoute } from "@/lib/server/brain-streak-routes";

export const runtime = "nodejs";

export const POST = brainStreakActionRoute("sequence-recall", 4000);
