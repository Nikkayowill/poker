import { dailyArchiveRoute } from "@/lib/server/daily-puzzle-routes";
import { listConnectionsArchive, toConnectionsErrorResponse } from "@/lib/server/connections-service";

export const runtime = "nodejs";

export const GET = dailyArchiveRoute("arcade:connections", listConnectionsArchive, toConnectionsErrorResponse);
