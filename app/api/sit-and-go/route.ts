import { NextResponse } from "next/server";
import { z } from "zod";
import { STAKES_TIERS } from "@/lib/game/tiers";
import {
  openSitAndGoTable,
  readSitAndGoLobby,
  toSitAndGoErrorResponse,
} from "@/lib/server/sit-and-go-service";
import { refuseStakedEntry } from "@/lib/server/staked-entry";
import { refuse, sessionRoute } from "@/lib/server/session-route";

export const runtime = "nodejs";

const openSchema = z.object({
  tier: z.enum(STAKES_TIERS),
});

export const GET = sessionRoute(
  "sit-and-go:read",
  120,
  toSitAndGoErrorResponse,
  async (request, token) => {
    const lobby = await readSitAndGoLobby(token);
    return NextResponse.json(lobby);
  },
);

// Every accepted call here escrows Gold, same posture as cribbage:open.
export const POST = sessionRoute(
  "sit-and-go:open",
  30,
  toSitAndGoErrorResponse,
  async (request, token) => {
    const parsed = openSchema.safeParse(await request.json().catch(() => ({})));
    if (!parsed.success) {
      return refuse("Choose a real stakes tier to open a table.", 400);
    }
    const refused = await refuseStakedEntry(token);
    if (refused) return refused;

    const result = await openSitAndGoTable(token, parsed.data.tier);
    return NextResponse.json(result);
  },
);
