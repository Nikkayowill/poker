import { stackAcresFree } from "@/lib/server/stackacres-launch";
import { NextResponse } from "next/server";
import { listProfiles } from "@/lib/server/profile-store";
import { adminRoute } from "@/lib/server/admin-route";

export const runtime = "nodejs";

export const GET = adminRoute({
  bucket: "admin:profiles:list",
  perMinute: 20,
  failure: "Could not list profiles.",
}, async () => {
  const [profiles, free] = await Promise.all([listProfiles(), stackAcresFree().catch(() => null)]);
  return NextResponse.json({ profiles, stackacresFree: free });
});
