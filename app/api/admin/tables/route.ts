import { NextResponse } from "next/server";
import { archiveStaleGames, countActiveGames } from "@/lib/server/game-store";
import { adminRoute } from "@/lib/server/admin-route";
import { recordAdminAction } from "@/lib/server/admin-audit";

export const runtime = "nodejs";

export const GET = adminRoute({
  bucket: "admin:tables",
  access: "moderator",
  perMinute: 20,
  failure: "Could not count active tables.",
}, async () => {
  const counts = await countActiveGames();
  return NextResponse.json(counts);
});

const MAX_SWEEP_ROUNDS = 40;

export const POST = adminRoute({
  bucket: "admin:tables:sweep",
  access: "admin",
  perMinute: 5,
  failure: "Could not sweep stale tables.",
}, async (request) => {
  let total = 0;
  for (let round = 0; round < MAX_SWEEP_ROUNDS; round += 1) {
    const archived = await archiveStaleGames();
    total += archived;
    if (archived === 0) break;
  }
  await recordAdminAction(request, "tables.sweep", null, { archived: total });
  return NextResponse.json({ archived: total });
});
