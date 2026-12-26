import { NextRequest, NextResponse } from "next/server";
import { isAdminAuthorized } from "@/lib/server/admin-auth";
import { recordAdminAction } from "@/lib/server/admin-audit";
import { enforceRateLimit } from "@/lib/server/rate-limit";
import { setStackAcresFree } from "@/lib/server/stackacres-launch";

export async function POST(request: NextRequest) {
  const limited = await enforceRateLimit(request, "admin:stackacres-launch", 20, 60_000);
  if (limited) return limited;
  if (!isAdminAuthorized(request)) return NextResponse.json({ error: "Not found." }, { status: 404 });
  const body = await request.json().catch(() => null);
  if (typeof body?.free !== "boolean") {
    return NextResponse.json({ error: "Choose a launch access mode." }, { status: 400 });
  }
  const free = body.free;
  try {
    await setStackAcresFree(free);
    await recordAdminAction(request, "stackacres.launch", null, { free });
    return NextResponse.json({ free });
  } catch {
    return NextResponse.json({ error: "Could not update StackAcres launch access." }, { status: 503 });
  }
}
