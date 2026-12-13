import { NextRequest, NextResponse } from "next/server";
import { enforceRateLimit } from "@/lib/server/rate-limit";
import { readSessionToken } from "@/lib/server/session";
import { stackacresLocked, tokenHasStackAcresAccess } from "@/lib/server/stackacres-access";
import { recordStackAcresPlaytime } from "@/lib/server/stackacres-playtime";
import { publicErrorMessage } from "@/lib/server/public-error";

export const runtime = "nodejs";

/**
 * The farm's once-a-minute "still here". It carries no time: the server adds
 * the seconds since the last ping (lib/server/stackacres-playtime.ts).
 * Limiter first, then the access gate, same order as the read route.
 */
export async function POST(request: NextRequest) {
  const limited = await enforceRateLimit(request, "stackacres:playtime", 20, 60 * 1000);
  if (limited) return limited;

  const token = readSessionToken(request);
  if (!token || !(await tokenHasStackAcresAccess(token))) return stackacresLocked();

  try {
    await recordStackAcresPlaytime(token);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return NextResponse.json({ error: publicErrorMessage(error, "Could not record play time.") }, { status: 500 });
  }
}
