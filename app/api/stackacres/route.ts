import { NextRequest, NextResponse } from "next/server";
import { readStackAcres, toStackAcresErrorResponse } from "@/lib/server/stackacres-service";
import { enforceRateLimit } from "@/lib/server/rate-limit";
import { stackacresLocked, tokenHasStackAcresAccess } from "@/lib/server/stackacres-access";
import { readSessionToken } from "@/lib/server/session";
import { resolveChronoNow } from "@/lib/server/chrono-delorean";
import { farmTarget, withStackAcresSaveSlot } from "@/lib/server/stackacres-save-slot-context";

export const runtime = "nodejs";

/** Read-only, so it never mints a session. The limiter runs before the access gate, which costs a database read. */
export async function GET(request: NextRequest) {
  const limited = await enforceRateLimit(request, "stackacres:read", 120, 60 * 1000);
  if (limited) return limited;

  const token = readSessionToken(request);
  if (!token || !(await tokenHasStackAcresAccess(token))) return stackacresLocked();

  try {
    const now = await resolveChronoNow(token);
    const slot = farmTarget(request);
    return NextResponse.json(await withStackAcresSaveSlot(slot, () => readStackAcres(token, now)));
  } catch (error) {
    return toStackAcresErrorResponse(error);
  }
}
