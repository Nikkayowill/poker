import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { ArcadeRequestError } from "@/lib/server/arcade-request";
import { deleteFarmSave, ensurePlayerAndFarmSave } from "@/lib/server/profile-store";
import { settlePendingStackAcresPayouts } from "@/lib/server/stackacres-payout-store";
import { settlePendingStackAcresSales } from "@/lib/server/stackacres-sale-store";
import { enforceRateLimit } from "@/lib/server/rate-limit";
import { stackacresLocked, tokenHasStackAcresAccess } from "@/lib/server/stackacres-access";
import { readSessionToken } from "@/lib/server/session";

export const runtime = "nodejs";

const bodySchema = z.object({ generation: z.uuid(), slot: z.number().int().min(1).max(3), expectedRevision: z.number().int().min(0) });

export async function POST(request: NextRequest) {
  const limited = await enforceRateLimit(request, "stackacres:saves:delete", 6, 60_000);
  if (limited) return limited;
  const token = readSessionToken(request);
  if (!token || !(await tokenHasStackAcresAccess(token))) return stackacresLocked();
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Choose one of the three farm saves." }, { status: 400 });

  try {
    // A deleted farm takes its receipts with it, so anything still owed is paid first.
    const { slot, generation } = parsed.data;
    const { farmProfileId } = await ensurePlayerAndFarmSave(token, { slot, generation });
    await settlePendingStackAcresSales(farmProfileId);
    await settlePendingStackAcresPayouts(farmProfileId);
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
