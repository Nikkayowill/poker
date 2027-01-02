import { NextResponse } from "next/server";
import { adminRoute } from "@/lib/server/admin-route";

// Older dashboards must not be able to reopen the farm during the beta.
export const POST = adminRoute({
  bucket: "admin:stackacres-launch", perMinute: 20, failure: "Private beta only.",
}, async () => NextResponse.json({ error: "Private beta requires individual approval." }, { status: 410 }));
