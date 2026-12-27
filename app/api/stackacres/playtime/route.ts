import { NextRequest, NextResponse } from "next/server";
import { enforceRateLimit } from "@/lib/server/rate-limit";
import { readSessionToken } from "@/lib/server/session";
import { stackacresLocked, tokenHasStackAcresAccess } from "@/lib/server/stackacres-access";
import { recordStackAcresPlaytime } from "@/lib/server/stackacres-playtime";
import { publicErrorMessage } from "@/lib/server/public-error";
import { FARM_SAVE_GONE, touchFarmSave } from "@/lib/server/profile-store";
import { farmTarget } from "@/lib/server/stackacres-save-slot-context";
import { SAVE_GONE_REASON } from "@/lib/stackacres/save-visit";

export const runtime = "nodejs";

/** Carries no time: the server adds the seconds since the last ping (lib/server/stackacres-playtime.ts). */
export async function POST(request: NextRequest) {
  const limited = await enforceRateLimit(request, "stackacres:playtime", 20, 60 * 1000);
  if (limited) return limited;

  const token = readSessionToken(request);
  if (!token || !(await tokenHasStackAcresAccess(token))) return stackacresLocked();

  try {
    await recordStackAcresPlaytime(token);
    // Best-effort: a missed stamp only leaves the save's "last played" a little old.
    const slot = farmTarget(request);
    if (slot.generation) {
      const touched = await touchFarmSave(token, slot).catch((error: unknown) => {
        console.error("stackacres.save_slot_touch_failed", { slot: slot.slot, error });
        return null;
      });
      if (touched === false) return NextResponse.json({ error: FARM_SAVE_GONE, reason: SAVE_GONE_REASON }, { status: 409 });
    }
    return NextResponse.json({ ok: true });
  } catch (error) {
    return NextResponse.json({ error: publicErrorMessage(error, "Could not record play time.") }, { status: 500 });
  }
}
