import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { ArcadeRequestError } from "@/lib/server/arcade-request";
import { ensurePlayerAndFarmSave, selectFarmSave } from "@/lib/server/profile-store";
import { enforceRateLimit } from "@/lib/server/rate-limit";
import { settlePendingStackAcresPayouts } from "@/lib/server/stackacres-payout-store";
import { settlePendingStackAcresSales } from "@/lib/server/stackacres-sale-store";
import { stackacresLocked, tokenHasStackAcresAccess } from "@/lib/server/stackacres-access";
import { readSessionToken } from "@/lib/server/session";

export const runtime = "nodejs";

const farmNameSchema = z.string().trim().min(1).max(24).regex(/^[\p{L}\p{N} '.-]+$/u);

const bodySchema = z.object({ generation: z.uuid(), slot: z.number().int().min(1).max(3), name: farmNameSchema.optional() });

export async function POST(request: NextRequest) {
  const limited = await enforceRateLimit(request, "stackacres:saves:select", 12, 60_000);
  if (limited) return limited;
  const token = readSessionToken(request);
  if (!token || !(await tokenHasStackAcresAccess(token))) return stackacresLocked();
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Pick one of the three saves. A farm name is 1 to 24 letters, numbers or spaces." }, { status: 400 });

  try {
    const { slot, name, generation } = parsed.data;
    if (!(await selectFarmSave(token, slot, generation, name))) {
      return NextResponse.json({ error: "That save changed. Choose your farm again." }, { status: 409 });
    }
    // Pays anything an earlier visit recorded but could not pay. Opening the farm never waits on it succeeding.
    try {
      const { farmProfileId } = await ensurePlayerAndFarmSave(token, { slot, generation });
      for (const settle of [settlePendingStackAcresSales, settlePendingStackAcresPayouts]) await settle(farmProfileId);
    } catch (error) {
      console.error("stackacres.pending_payments_failed", { slot, error });
    }
    return NextResponse.json({ slot, generation });
  } catch (error) {
    if (error instanceof ArcadeRequestError) return NextResponse.json({ error: error.message }, { status: error.status });
    console.error("stackacres.save_slot_select_failed", { slot: parsed.data.slot, error });
    return NextResponse.json({ error: "Could not open that farm save." }, { status: 500 });
  }
}
