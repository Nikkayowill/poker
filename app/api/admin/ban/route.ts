import { NextResponse } from "next/server";
import { z } from "zod";
import { banProfile } from "@/lib/server/profile-store";
import { adminPost } from "@/lib/server/admin-route";
import { recordAdminAction } from "@/lib/server/admin-audit";

export const runtime = "nodejs";

const bodySchema = z.object({
  profileId: z.string().uuid(),
  banned: z.boolean(),
});

export const POST = adminPost({
  bucket: "admin:ban",
  access: "moderator",
  perMinute: 20,
  schema: bodySchema,
  invalid: "Provide a valid profileId and banned flag.",
  failure: "Could not update that profile's ban status.",
}, async (body, request) => {
  await banProfile(body.profileId, body.banned);
  await recordAdminAction(request, body.banned ? "profile.ban" : "profile.unban", body.profileId);
  return NextResponse.json({ ok: true });
});
