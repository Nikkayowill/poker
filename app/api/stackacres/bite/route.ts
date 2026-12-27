import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { FISHING_DEPTHS, FISHING_WATERS } from "@/lib/stackacres/fishing";
import { toArcadeErrorResponse } from "@/lib/server/arcade-request";
import { resolveChronoNow } from "@/lib/server/chrono-delorean";
import { ensurePlayerAndFarmSave } from "@/lib/server/profile-store";
import { enforceRateLimit } from "@/lib/server/rate-limit";
import { readSessionToken } from "@/lib/server/session";
import { stackacresLocked, tokenHasStackAcresAccess } from "@/lib/server/stackacres-access";
import { biteFor } from "@/lib/server/stackacres-fishing";
import { farmTarget } from "@/lib/server/stackacres-save-slot-context";
import { readStackAcresSkillXp } from "@/lib/server/stackacres-skill-store";

export const runtime = "nodejs";

const flag = z.enum(["0", "1"]).transform((value) => value === "1");
const querySchema = z.object({
  depth: z.enum(FISHING_DEPTHS).optional(),
  water: z.enum(FISHING_WATERS),
  night: flag,
  bait: flag,
  cast: z.coerce.number().min(0).max(1),
});

/**
 * What is about to take the line, asked while the float is still settling so the fight can draw the real fish.
 * Read-only: it spends nothing and stores nothing. `catch-fish` works the same fish out again when it is landed.
 */
export async function GET(request: NextRequest) {
  const limited = await enforceRateLimit(request, "stackacres:bite", 60, 60 * 1000);
  if (limited) return limited;
  const token = readSessionToken(request);
  if (!token || !(await tokenHasStackAcresAccess(token))) return stackacresLocked();
  const parsed = querySchema.safeParse(Object.fromEntries(request.nextUrl.searchParams));
  if (!parsed.success) return NextResponse.json({ error: "That isn't a cast." }, { status: 400 });
  try {
    const { farmProfileId } = await ensurePlayerAndFarmSave(token, farmTarget(request));
    const [skills, now] = await Promise.all([readStackAcresSkillXp(farmProfileId), resolveChronoNow(token)]);
    const hookedAt = now.getTime();
    return NextResponse.json({ bite: biteFor(farmProfileId, skills.fishing, parsed.data, hookedAt), hookedAt });
  } catch (error) {
    return toArcadeErrorResponse(error, "The water has gone quiet.");
  }
}
