import { NextResponse } from "next/server";
import { z } from "zod";
import { deleteProfiles } from "@/lib/server/profile-store";
import { adminPost } from "@/lib/server/admin-route";
import { recordAdminAction } from "@/lib/server/admin-audit";

export const runtime = "nodejs";

const bodySchema = z.object({
  profileId: z.string().uuid().optional(),
  profileIds: z.array(z.string().uuid()).min(1).max(1000).optional(),
}).refine((body) => Boolean(body.profileId || body.profileIds?.length), {
  message: "Choose at least one profile.",
});

export const POST = adminPost({
  bucket: "admin:delete-profile",
  confirm: true,
  perMinute: 30,
  schema: bodySchema,
  invalid: "Provide between 1 and 1,000 valid profile IDs.",
  failure: "Could not delete that profile.",
}, async (body, request) => {
  const profileIds = [
    ...(body.profileIds ?? []),
    ...(body.profileId ? [body.profileId] : []),
  ];
  const deletedIds = await deleteProfiles(profileIds);
  await recordAdminAction(
    request,
    "profile.delete",
    deletedIds.length === 1 ? deletedIds[0] : `${deletedIds.length} profiles`,
    { deletedIds, requested: profileIds.length },
  );
  if (body.profileId && deletedIds.length === 0) {
    return NextResponse.json({ error: "Profile not found." }, { status: 404 });
  }
  return NextResponse.json({
    ok: true,
    deletedIds,
    deletedCount: deletedIds.length,
  });
});
