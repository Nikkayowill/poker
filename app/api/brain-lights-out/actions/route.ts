import { z } from "zod";
import { LIGHTS_OUT_MAX_SIZE } from "@/lib/arcade/brain-lights-out";
import { lightsOutService, tapLightsOut } from "@/lib/server/brain-lights-out-service";
import { soloActionRoute, versionSchema } from "@/lib/server/solo-wager-routes";

export const runtime = "nodejs";

export const POST = soloActionRoute({
  key: "brain-lights-out",
  service: lightsOutService,
  move: z.object({
    action: z.literal("tap"),
    version: versionSchema,
    index: z.number().int().min(0).max(LIGHTS_OUT_MAX_SIZE * LIGHTS_OUT_MAX_SIZE - 1),
  }),
  badMove: "Tap a tile.",
  play: tapLightsOut,
});
