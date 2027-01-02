import { NextResponse } from "next/server";
import { listProfiles } from "@/lib/server/profile-store";
import { adminRoute } from "@/lib/server/admin-route";

export const runtime = "nodejs";

export const GET = adminRoute({
  bucket: "admin:profiles:list",
  perMinute: 20,
  failure: "Could not list profiles.",
}, async () => {
  return NextResponse.json({ profiles: await listProfiles() });
});
