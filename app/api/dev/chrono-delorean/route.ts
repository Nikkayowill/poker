import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  CHRONO_DELOREAN_ENABLED,
  advanceChronoDeloreanOffset,
  readChronoDeloreanStatus,
  resetChronoDeloreanOffset,
  setChronoDeloreanOffset,
} from "@/lib/server/chrono-delorean";
import { isAdminAuthorized } from "@/lib/server/admin-auth";
import { enforceRateLimit } from "@/lib/server/rate-limit";
import { readSessionToken } from "@/lib/server/session";

export const runtime = "nodejs";

/**
 * Reads or moves the time offset on the caller's own farm, never another player's. The flag and the admin cookie
 * are checked before the session is read, and both answer 404 so a prober learns nothing.
 */
const bodySchema = z.discriminatedUnion("op", [
  z.object({ op: z.literal("set"), offsetMs: z.number().int() }),
  z.object({ op: z.literal("advance"), deltaMs: z.number().int().refine((v) => v !== 0) }),
  z.object({ op: z.literal("reset") }),
]);

async function guard(request: NextRequest): Promise<NextResponse | null> {
  if (!CHRONO_DELOREAN_ENABLED) return NextResponse.json({ error: "Not found." }, { status: 404 });
  if (!await isAdminAuthorized(request)) return NextResponse.json({ error: "Not found." }, { status: 404 });
  return null;
}

export async function GET(request: NextRequest) {
  const limited = await enforceRateLimit(request, "dev:chrono-delorean:read", 60, 60 * 1000);
  if (limited) return limited;

  const blocked = await guard(request);
  if (blocked) return blocked;

  const token = readSessionToken(request);
  if (!token) return NextResponse.json({ error: "No session to time-shift." }, { status: 400 });

  return NextResponse.json(await readChronoDeloreanStatus(token));
}

export async function POST(request: NextRequest) {
  const limited = await enforceRateLimit(request, "dev:chrono-delorean:write", 30, 60 * 1000);
  if (limited) return limited;

  const blocked = await guard(request);
  if (blocked) return blocked;

  const token = readSessionToken(request);
  if (!token) return NextResponse.json({ error: "No session to time-shift." }, { status: 400 });

  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Send a valid op." }, { status: 400 });
  }

  try {
    const status = await (async () => {
      switch (parsed.data.op) {
        case "set":
          return setChronoDeloreanOffset(token, parsed.data.offsetMs);
        case "advance":
          return advanceChronoDeloreanOffset(token, parsed.data.deltaMs);
        case "reset":
          return resetChronoDeloreanOffset(token);
      }
    })();
    return NextResponse.json(status);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not move that clock.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
