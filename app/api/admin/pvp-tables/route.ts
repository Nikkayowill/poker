import { NextResponse } from "next/server";
import { z } from "zod";
import { cancelWaitingPvpTable, listWaitingPvpTables } from "@/lib/server/admin-live-tables";
import { adminPost, adminRoute } from "@/lib/server/admin-route";
import { recordAdminAction } from "@/lib/server/admin-audit";

export const runtime = "nodejs";

export const GET = adminRoute({
  bucket: "admin:pvp-tables",
  access: "moderator",
  perMinute: 20,
  failure: "Could not load waiting PvP tables.",
}, async () => {
  const tables = await listWaitingPvpTables();
  return NextResponse.json({ tables });
});

const bodySchema = z.object({
  kind: z.enum(["heads-up", "cribbage", "sit-and-go"]),
  tableId: z.string().uuid(),
});

export const POST = adminPost({
  bucket: "admin:pvp-tables:cancel",
  access: "admin",
  perMinute: 20,
  schema: bodySchema,
  invalid: "Provide a valid kind and tableId.",
  failure: "Could not cancel that table.",
}, async (body, request) => {
  const result = await cancelWaitingPvpTable(body.kind, body.tableId);
  await recordAdminAction(request, "pvp-table.cancel", body.tableId, { kind: body.kind });
  return NextResponse.json(result);
});
