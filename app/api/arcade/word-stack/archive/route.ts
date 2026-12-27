import { dailyArchiveRoute } from "@/lib/server/daily-puzzle-routes";
import { listWordStackArchive, toWordStackErrorResponse } from "@/lib/server/word-stack-service";

export const runtime = "nodejs";

export const GET = dailyArchiveRoute("arcade:word-stack", listWordStackArchive, toWordStackErrorResponse);
