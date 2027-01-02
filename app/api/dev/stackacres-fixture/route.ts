import { NextRequest, NextResponse } from "next/server";
import { isAdminAuthorized } from "@/lib/server/admin-auth";
import { adminClient } from "@/lib/server/supabase-admin";
import { readSessionToken } from "@/lib/server/session";
import { randomUUID } from "node:crypto";
import { ensureProfile, linkProfileToUser } from "@/lib/server/profile-store";
import { createStackAcresContract } from "@/lib/server/stackacres-store";
import { drawStackAcresFarmBoard, readStackAcresFarmBoard, writeStackAcresFarmBoard } from "@/lib/server/stackacres-farm-board-store";
import { farmBoardPeriods } from "@/lib/server/stackacres-farm-board-service";
import { freshFarmBoard } from "@/lib/stackacres/farm-board";
import { resolveChronoNow } from "@/lib/server/chrono-delorean";

export const runtime = "nodejs";

/** Deterministic acceptance fixtures. Never available to a deployed app or a real database. */
export async function POST(request: NextRequest) {
  if (process.env.NODE_ENV !== "development" || process.env.STACKACRES_E2E !== "1" ||
      adminClient() || !await isAdminAuthorized(request)) {
    return NextResponse.json({ error: "Not found." }, { status: 404 });
  }
  const token = readSessionToken(request);
  if (!token) return NextResponse.json({ error: "No session." }, { status: 400 });
  const input = await request.json().catch(() => null);
  if (input?.fixture === "beta-account") {
    await linkProfileToUser(token, randomUUID());
    return NextResponse.json({ ok: true });
  }
  if (input?.fixture !== "flour-contract" && input?.fixture !== "chop-board") {
    return NextResponse.json({ error: "Unknown fixture." }, { status: 400 });
  }
  const profile = await ensureProfile(token);
  if (input.fixture === "flour-contract") {
    await createStackAcresContract(profile.id, { item: "flour", quantity: 2, goldReward: 60, influenceReward: 2 });
  } else {
    const period = farmBoardPeriods(await resolveChronoNow(token)).find((period) => period.kind === "daily")!;
    const board = freshFarmBoard(["easy_chop_3"]);
    const prior = await readStackAcresFarmBoard(profile.id, period.kind, period.start);
    if (prior) await writeStackAcresFarmBoard(profile.id, period.kind, period.start, board, prior.version);
    else await drawStackAcresFarmBoard(profile.id, period.kind, period.start, board);
  }
  return NextResponse.json({ ok: true });
}
