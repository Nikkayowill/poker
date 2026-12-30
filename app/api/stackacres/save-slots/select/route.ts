import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { ArcadeRequestError } from "@/lib/server/arcade-request";
import { ensurePlayerAndFarmSave, selectFarmSave } from "@/lib/server/profile-store";
import { settlePendingStackAcresPayouts } from "@/lib/server/stackacres-payout-store";
import { settlePendingStackAcresSales } from "@/lib/server/stackacres-sale-store";
import { returnStrandedStackAcresGoods } from "@/lib/server/stackacres-tables/at-once";
import { farmWriteGate } from "../../write-gate";

export const runtime = "nodejs";

const farmNameSchema = z.string().trim().min(1).max(24).regex(/^[\p{L}\p{N} '.-]+$/u);

const bodySchema = z.object({ generation: z.uuid(), slot: z.number().int().min(1).max(3), name: farmNameSchema.optional() });

export async function POST(request: NextRequest) {
  // A suspended account is refused here too: this route writes, and opening a farm pays what it is owed.
  const gate = await farmWriteGate(request, { key: "stackacres:saves:select", perMinute: 12 });
  if ("refusal" in gate) return gate.refusal;
  const { token } = gate;
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Pick one of the three saves. A farm name is 1 to 24 letters, numbers or spaces." }, { status: 400 });

  try {
    const { slot, name, generation } = parsed.data;
    if (!(await selectFarmSave(token, slot, generation, name))) {
      return NextResponse.json({ error: "That save changed. Choose your farm again." }, { status: 409 });
    }
    // Pays anything an earlier visit recorded but could not pay, and puts back materials it left set aside. Opening the farm never waits on it succeeding.
    try {
      const { farmProfileId } = await ensurePlayerAndFarmSave(token, { slot, generation });
      for (const settle of [settlePendingStackAcresSales, settlePendingStackAcresPayouts, returnStrandedStackAcresGoods]) {
        // One kind failing must not leave the other unpaid.
        await settle(farmProfileId).catch((error: unknown) => console.error("stackacres.pending_payments_failed", { slot, error }));
      }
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
