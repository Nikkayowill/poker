import { NextResponse } from "next/server";
import { z } from "zod";
import { MIN_DUEL_STAKE } from "@/lib/pvp/match-contract";
import {
  listOpenCribbageTables,
  openCribbageTable,
  readMyCribbageTable,
  toCribbageErrorResponse,
} from "@/lib/server/cribbage-service";
import { refuseStakedEntry } from "@/lib/server/staked-entry";
import { refuse, sessionRoute } from "@/lib/server/session-route";

export const runtime = "nodejs";

const openSchema = z.object({
  stake: z.number().int().min(MIN_DUEL_STAKE),
});

export const GET = sessionRoute(
  "cribbage:read",
  120,
  toCribbageErrorResponse,
  async (request, token) => {
    const mine = await readMyCribbageTable(token);
    // A finished table, or one this player quit, still lets them look for the next one.
    if (mine.table && mine.table.status !== "completed") {
      return NextResponse.json({ table: mine.table, tables: [], profile: mine.profile });
    }

    const open = await listOpenCribbageTables(token);
    return NextResponse.json({ table: mine.table, tables: open.tables, profile: open.profile });
  },
);

// Every accepted call here escrows Gold, same posture as pvp:challenge.
export const POST = sessionRoute(
  "cribbage:open",
  30,
  toCribbageErrorResponse,
  async (request, token) => {
    const parsed = openSchema.safeParse(await request.json().catch(() => ({})));
    if (!parsed.success) {
      return refuse(`Wager at least ${MIN_DUEL_STAKE.toLocaleString()} Gold to open a table.`, 400);
    }
    const refused = await refuseStakedEntry(token);
    if (refused) return refused;

    const result = await openCribbageTable(token, parsed.data.stake);
    return NextResponse.json(result);
  },
);
