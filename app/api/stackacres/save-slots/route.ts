import { NextRequest, NextResponse } from "next/server";
import { listFarmSaves } from "@/lib/server/profile-store";
import { enforceRateLimit } from "@/lib/server/rate-limit";
import { stackacresLocked, tokenHasStackAcresAccess } from "@/lib/server/stackacres-access";
import { readSessionToken } from "@/lib/server/session";

export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  const limited = await enforceRateLimit(request, "stackacres:saves", 30, 60_000);
  if (limited) return limited;
  const token = readSessionToken(request);
  if (!token || !(await tokenHasStackAcresAccess(token))) return stackacresLocked();

  try {
    return NextResponse.json({ slots: await listFarmSaves(token) });
  } catch (error) {
    console.error("stackacres.save_slots_list_failed", { error });
    return NextResponse.json({ error: "Could not load farm saves." }, { status: 500 });
  }
}
