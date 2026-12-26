import { stackAcresFree } from "@/lib/server/stackacres-launch";
import { NextRequest, NextResponse } from "next/server";
import { listProfiles } from "@/lib/server/profile-store";
import { enforceRateLimit } from "@/lib/server/rate-limit";
import { isAdminAuthorized } from "@/lib/server/admin-auth";
import { publicErrorMessage } from "@/lib/server/public-error";

export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  const limited = await enforceRateLimit(request, "admin:profiles:list", 20, 60 * 1000);
  if (limited) return limited;
  if (!isAdminAuthorized(request)) {
    return NextResponse.json({ error: "Not found." }, { status: 404 });
  }
  try {
    const [profiles, free] = await Promise.all([listProfiles(), stackAcresFree().catch(() => null)]);
    return NextResponse.json({ profiles, stackacresFree: free });
  } catch (error) {
    const message = publicErrorMessage(error, "Could not list profiles.");
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
