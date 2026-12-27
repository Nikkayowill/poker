import { NextResponse } from "next/server";
import { z } from "zod";
import { MACHINE_RAW_ITEMS } from "@/lib/stackacres/machine-items";
import { adjustStackAcresInventory } from "@/lib/server/stackacres-store";
import { adminPost } from "@/lib/server/admin-route";
import { recordAdminAction } from "@/lib/server/admin-audit";

export const runtime = "nodejs";

// Gathered materials only (Wood, Stone, Iron Ore and the like), for testing what
// they pay for before every one has a way to be earned.
const bodySchema = z.object({
  profileId: z.string().uuid(),
  item: z.enum(MACHINE_RAW_ITEMS),
  delta: z.number().int().refine((value) => value !== 0, "delta must not be zero"),
});

export const POST = adminPost({
  bucket: "admin:stackacres:items",
  perMinute: 30,
  schema: bodySchema,
  invalid: "Provide a valid profileId, item and non-zero delta.",
  failure: "Could not adjust that item.",
}, async (body, request) => {
  const { profileId, item, delta } = body;
  const quantity = await adjustStackAcresInventory(profileId, item, delta);
  if (quantity === null) return NextResponse.json({ error: `Not that much ${item} to take.` }, { status: 400 });
  await recordAdminAction(request, "stackacres.items", profileId, { item, delta });
  return NextResponse.json({ item, quantity });
});
