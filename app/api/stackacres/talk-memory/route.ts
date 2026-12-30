import { NextRequest, NextResponse } from "next/server";
import { toArcadeErrorResponse } from "@/lib/server/arcade-request";
import { ensurePlayerAndFarmSave } from "@/lib/server/profile-store";
import { enforceRateLimit } from "@/lib/server/rate-limit";
import { readSessionToken } from "@/lib/server/session";
import { stackacresLocked, tokenHasStackAcresAccess } from "@/lib/server/stackacres-access";
import { farmTarget } from "@/lib/server/stackacres-save-slot-context";
import { readStackAcresTalkMemory, writeStackAcresTalkMemory } from "@/lib/server/stackacres-talk-memory-store";
import { joinTalkRecords, parseTalkRecord, talkChanges } from "@/lib/stackacres/talk/memory";
import { farmWriteGate } from "../write-gate";

export const runtime = "nodejs";

/** Everyone in town with a full memory is about half this. */
const MAX_BYTES = 32 * 1024;
const WRITE_ATTEMPTS = 3;
const NOT_A_MEMORY = "That isn't a memory of anyone.";

/** What the townspeople remember of this farmer. Read-only: it stores nothing. */
export async function GET(request: NextRequest) {
  const limited = await enforceRateLimit(request, "stackacres:talk-memory:read", 30, 60 * 1000);
  if (limited) return limited;
  const token = readSessionToken(request);
  if (!token || !(await tokenHasStackAcresAccess(token))) return stackacresLocked();
  try {
    const { farmProfileId } = await ensurePlayerAndFarmSave(token, farmTarget(request));
    return NextResponse.json({ talk: (await readStackAcresTalkMemory(farmProfileId))?.talk ?? null });
  } catch (error) {
    return toArcadeErrorResponse(error, "Could not read what the town remembers.");
  }
}

/** Joins what a device sends with what is kept, and answers the result. A device may send only what changed. */
export async function POST(request: NextRequest) {
  const gate = await farmWriteGate(request, { key: "stackacres:talk-memory:save", perMinute: 30 });
  if ("refusal" in gate) return gate.refusal;

  const raw = await request.text().catch(() => "");
  if (Buffer.byteLength(raw, "utf8") > MAX_BYTES) return NextResponse.json({ error: NOT_A_MEMORY }, { status: 400 });
  let sent: unknown = null;
  try {
    sent = (JSON.parse(raw) as { talk?: unknown } | null)?.talk;
  } catch {
    // Refused below, like anything else that isn't one.
  }
  const talk = parseTalkRecord(sent);
  if (!talk) return NextResponse.json({ error: NOT_A_MEMORY }, { status: 400 });

  try {
    const { farmProfileId } = await ensurePlayerAndFarmSave(gate.token, farmTarget(request));
    for (let attempt = 0; attempt < WRITE_ATTEMPTS; attempt += 1) {
      const kept = await readStackAcresTalkMemory(farmProfileId);
      if (!kept) return NextResponse.json({ talk: null });
      // Checked again once joined, so a farm can never hold more people than the limit.
      const joined = parseTalkRecord(joinTalkRecords(kept.talk ?? {}, talk)) ?? {};
      if (Object.keys(talkChanges(joined, kept.talk ?? {})).length === 0) return NextResponse.json({ talk: joined });
      if (await writeStackAcresTalkMemory(farmProfileId, kept.version, joined, new Date())) {
        return NextResponse.json({ talk: joined });
      }
    }
    return NextResponse.json({ error: "The town was busy. It will save the next time you talk." }, { status: 409 });
  } catch (error) {
    return toArcadeErrorResponse(error, "Could not save what the town remembers.");
  }
}
