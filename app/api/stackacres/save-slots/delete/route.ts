import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { ArcadeRequestError } from "@/lib/server/arcade-request";
import { deleteFarmSave, ensurePlayerAndFarmSave } from "@/lib/server/profile-store";
import { settlePendingStackAcresPayouts } from "@/lib/server/stackacres-payout-store";
import { settlePendingStackAcresSales } from "@/lib/server/stackacres-sale-store";
import { farmWriteGate } from "../../write-gate";

export const runtime = "nodejs";

const bodySchema = z.object({ generation: z.uuid(), slot: z.number().int().min(1).max(3), expectedRevision: z.number().int().min(0) });

export async function POST(request: NextRequest) {
  // A suspended account is refused here too: this route writes, and opening a farm pays what it is owed.
  const gate = await farmWriteGate(request, { key: "stackacres:saves:delete", perMinute: 6 });
  if ("refusal" in gate) return gate.refusal;
  const { token } = gate;
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Choose one of the three farm saves." }, { status: 400 });

  try {
    // A deleted farm takes its receipts with it, so anything still owed is paid first.
    const { slot, generation } = parsed.data;
    const { farmProfileId } = await ensurePlayerAndFarmSave(token, { slot, generation });
    try {
      await settlePendingStackAcresSales(farmProfileId);
      await settlePendingStackAcresPayouts(farmProfileId);
    } catch (error) {
      console.error("stackacres.pending_payments_failed", { slot, error });
      return NextResponse.json(
        { error: "This farm is still owed a payment, so it wasn't deleted. Try again in a little while." },
        { status: 503 },
      );
    }
    const result = await deleteFarmSave(token, parsed.data.slot, parsed.data.expectedRevision, parsed.data.generation);
    if (!result.ok) {
      return NextResponse.json(
        { error: "That farm was played since you opened this list. Nothing was deleted.", code: "REVISION_CONFLICT", revision: result.farmRevision },
        { status: 409 },
      );
    }
    return NextResponse.json({ slot: parsed.data.slot });
  } catch (error) {
    // The save was replaced since the list was opened. Same answer as a played farm, so the list reloads.
    if (error instanceof ArcadeRequestError) {
      return NextResponse.json({ error: "That save changed. Nothing was deleted.", code: "REVISION_CONFLICT" }, { status: 409 });
    }
    console.error("stackacres.save_slot_delete_failed", { slot: parsed.data.slot, error });
    return NextResponse.json({ error: "Could not delete that farm." }, { status: 500 });
  }
}
