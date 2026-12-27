import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { enforceRateLimit } from "@/lib/server/rate-limit";
import {
  readOrCreateSessionToken,
  withSessionCookie,
  withSessionPreferenceCookie,
} from "@/lib/server/session";

const bodySchema = z.object({ remember: z.boolean() });

export async function POST(request: NextRequest) {
  const limited = await enforceRateLimit(request, "auth:session-preference", 10, 60 * 1000);
  if (limited) return limited;

  const token = readOrCreateSessionToken(request);

  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid session preference." }, { status: 400 });
  }

  const response = withSessionCookie(
    NextResponse.json({ ok: true }),
    token,
    { persistent: parsed.data.remember },
  );
  return withSessionPreferenceCookie(response, parsed.data.remember);
}
