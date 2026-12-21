import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { listFarmSaves, selectFarmSave } from "@/lib/server/profile-store";
import { enforceRateLimit } from "@/lib/server/rate-limit";
import { stackacresLocked, tokenHasStackAcresAccess } from "@/lib/server/stackacres-access";
import { readSessionToken } from "@/lib/server/session";

export const runtime = "nodejs";

// A farm name is what the player calls the save: plain words, 24 characters at most.
const farmNameSchema = z.string().trim().min(1).max(24).regex(/^[\p{L}\p{N} '.-]+$/u);

const bodySchema = z.object({ slot: z.number().int().min(1).max(3), name: farmNameSchema.optional() });

export async function POST(request: NextRequest) {
  const limited = await enforceRateLimit(request, "stackacres:saves:select", 12, 60_000);
  if (limited) return limited;
  const token = readSessionToken(request);
  if (!token || !(await tokenHasStackAcresAccess(token))) return stackacresLocked();
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Pick one of the three saves. A farm name is 1 to 24 letters, numbers or spaces." }, { status: 400 });

  try {
    const { slot, name } = parsed.data;
    const current = (await listFarmSaves(token)).find((candidate) => candidate.slot === slot);
    if (!current?.exists && !name) return NextResponse.json({ error: "Name your farm to start it." }, { status: 400 });
    await selectFarmSave(token, slot, current?.exists ? undefined : name);
    const response = NextResponse.json({ slot: parsed.data.slot });
    response.cookies.set("stackacres-save-slot", String(parsed.data.slot), {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/api/stackacres",
      maxAge: 60 * 60 * 24 * 365,
    });
    return response;
  } catch {
    return NextResponse.json({ error: "Could not open that farm save." }, { status: 500 });
  }
}
