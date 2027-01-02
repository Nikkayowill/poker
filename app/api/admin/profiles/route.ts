import { NextResponse } from "next/server";
import { listProfiles } from "@/lib/server/profile-store";
import { adminIdentity } from "@/lib/server/admin-auth";
import { adminRoute } from "@/lib/server/admin-route";

export const runtime = "nodejs";

export const GET = adminRoute({
  bucket: "admin:profiles:list",
  access: "moderator",
  perMinute: 20,
  failure: "Could not list profiles.",
}, async (request) => {
  const profiles = await listProfiles();
  const owner = adminIdentity(request)?.role === "owner";
  return NextResponse.json({ profiles: owner ? profiles : profiles.map((profile) => ({ ...profile, lastSeenIp: null })) });
});
