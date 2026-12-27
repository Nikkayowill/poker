import { z } from "zod";
import { MEMORY_MAX_TILES } from "@/lib/arcade/puzzles/memory";
import { flipMemory, memoryService } from "@/lib/server/ante-up-memory-service";
import { soloActionRoute, versionSchema } from "@/lib/server/solo-wager-routes";

export const runtime = "nodejs";

export const POST = soloActionRoute({
  key: "ante-up-memory",
  service: memoryService,
  move: z.object({
    action: z.literal("flip"),
    version: versionSchema,
    index: z.number().int().min(0).max(MEMORY_MAX_TILES - 1),
  }),
  badMove: "Send a card.",
  play: flipMemory,
});
