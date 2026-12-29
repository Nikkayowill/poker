import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { FISHING_DEPTHS, FISHING_WATERS } from "@/lib/stackacres/fishing";
import { resolveChronoNow } from "@/lib/server/chrono-delorean";
import { biteStackAcresFish, toStackAcresErrorResponse } from "@/lib/server/stackacres-service";
import { farmTarget, withStackAcresSaveSlot } from "@/lib/server/stackacres-save-slot-context";
import { farmWriteGate } from "../write-gate";

export const runtime = "nodejs";

const bodySchema = z.object({
  castId: z.string().uuid(),
  depth: z.enum(FISHING_DEPTHS).optional(),
  water: z.enum(FISHING_WATERS),
  bait: z.boolean(),
  cast: z.number().min(0).max(1),
});

/**
 * What is about to take the line, asked while the float is still settling so the fight can draw the real fish.
 * It spends the cast's energy: seeing the fish is the cast. Sent again with the same `castId` it answers the same
 * fish and spends nothing, and `catch-fish` with that id lands it for no more. Day or night is the farm's clock's.
 */
export async function POST(request: NextRequest) {
  const gate = await farmWriteGate(request, { key: "stackacres:bite", perMinute: 60 });
  if ("refusal" in gate) return gate.refusal;
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "That isn't a cast." }, { status: 400 });
  try {
    const now = await resolveChronoNow(gate.token);
    return NextResponse.json(await withStackAcresSaveSlot(farmTarget(request), () => biteStackAcresFish(gate.token, parsed.data, now)));
  } catch (error) {
    return toStackAcresErrorResponse(error);
  }
}
