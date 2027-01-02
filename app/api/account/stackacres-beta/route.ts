import { NextRequest, NextResponse } from "next/server";
import { stackAcresBetaAccess } from "@/lib/server/profile-store";
import { enforceRateLimit } from "@/lib/server/rate-limit";
import { readSessionToken } from "@/lib/server/session";

async function access(request: NextRequest, apply: boolean) {
  const limited = await enforceRateLimit(request, apply ? "farm:apply" : "farm:status", apply ? 8 : 60, 60_000);
  if (limited) return limited;
  if (apply && request.headers.get("x-request-beta") !== "1") {
    return NextResponse.json({ error: "Invalid request." }, { status: 403 });
  }
  try {
    const result = await stackAcresBetaAccess(readSessionToken(request), apply);
    return NextResponse.json(result, {
      status: apply && !("playerId" in result) ? 403 : 200,
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch {
    return NextResponse.json({ error: "Could not check beta access. Try again." }, { status: 503 });
  }
}

export const GET = (request: NextRequest) => access(request, false);
export const POST = (request: NextRequest) => access(request, true);
