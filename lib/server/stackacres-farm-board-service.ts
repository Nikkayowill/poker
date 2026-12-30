import "server-only";
import { utcDayKey, utcWeekKey } from "@/lib/missions/period";
import {
  advanceFarmBoard,
  claimFarmBoard,
  drawFarmBoardCodes,
  farmBoardEntry,
  farmBoardLines,
  freshFarmBoard,
  slotPeriodKind,
  sortFarmBoardLines,
  type FarmBoardEntry,
  type FarmBoardFacts,
  type FarmBoardPeriodKind,
  type FarmBoardView,
  type StoredFarmBoard,
} from "@/lib/stackacres/farm-board";
import { isLivestock, isMarketLivestock, isStackAcresCrop, type SeedStock, type StackAcresStock } from "@/lib/stackacres/catalogue";
import type { MachineKind } from "@/lib/stackacres/machines";
import type { FarmEvent } from "@/lib/stackacres/farm-events";
import {
  drawStackAcresFarmBoard,
  farmBoardFromBatchRow,
  readStackAcresFarmBoard,
  writeStackAcresFarmBoard,
  type FarmBoardRow,
} from "./stackacres-farm-board-store";
import { goldMovesSince } from "./profile-store";
import { STACKACRES_SAVE_SLOT_COUNT } from "./stackacres-save-slot-context";
import { payoutSaveGone, payStackAcresPayout, recordStackAcresPayout } from "./stackacres-payout-store";

/**
 * The Daily Farm Board. A read shows the board but never stores it; the period's first action stores it before
 * acting, so the stored board is the one on screen. Storing and advancing are best-effort and move no Gold. Only a
 * claim pays, and only a claim may fail the request.
 */

const BOARD_WRITE_ATTEMPTS = 3;
const BOARD_PAYOUT = "stackacres_farm_board";

interface FarmBoardPeriod {
  readonly kind: FarmBoardPeriodKind;
  readonly start: string;
  readonly end: string;
}

function endOfDay(day: string): string {
  const next = new Date(`${day}T00:00:00.000Z`);
  next.setUTCDate(next.getUTCDate() + 1);
  return next.toISOString();
}

function endOfWeek(monday: string): string {
  const next = new Date(`${monday}T00:00:00.000Z`);
  next.setUTCDate(next.getUTCDate() + 7);
  return next.toISOString();
}

export function farmBoardPeriods(now: Date): readonly FarmBoardPeriod[] {
  const day = utcDayKey(now);
  const week = utcWeekKey(now);
  return [
    { kind: "daily", start: day, end: endOfDay(day) },
    { kind: "weekly", start: week, end: endOfWeek(week) },
  ];
}

export function farmBoardFacts(
  stocks: readonly StackAcresStock[],
  seedStock: SeedStock,
  machines: readonly MachineKind[],
): FarmBoardFacts {
  return {
    machines,
    hasCrops: stocks.some(isStackAcresCrop) || Object.values(seedStock).some((held) => (held ?? 0) > 0),
    collects: stocks.some((stock) => isLivestock(stock) && !isMarketLivestock(stock)),
    feedsByHand: stocks.some((stock) => (machines.includes("feed_silo") ? isMarketLivestock(stock) : isLivestock(stock))),
  };
}

function periodBoard(profileId: string, period: FarmBoardPeriod, facts: FarmBoardFacts): StoredFarmBoard | null {
  const codes = drawFarmBoardCodes(period.kind, profileId, period.start, facts);
  return codes.length > 0 ? freshFarmBoard(codes) : null;
}

interface BatchedFarmBoards {
  readonly daily: FarmBoardRow | null;
  readonly weekly: FarmBoardRow | null;
}

export function farmBoardsFromBatch(
  daily: Record<string, unknown> | null,
  weekly: Record<string, unknown> | null,
): BatchedFarmBoards {
  return {
    daily: farmBoardFromBatchRow(daily as { board: StoredFarmBoard; version: number | string } | null),
    weekly: farmBoardFromBatchRow(weekly as { board: StoredFarmBoard; version: number | string } | null),
  };
}

/** A period with no stored board shows the one its first action will store. Never throws: the farm must still load. */
export async function farmBoardView(
  profileId: string,
  facts: FarmBoardFacts,
  now: Date,
  batched?: BatchedFarmBoards,
): Promise<FarmBoardView> {
  try {
    const periods = farmBoardPeriods(now);
    const boards = await Promise.all(
      periods.map(async (period) => {
        const existing =
          batched !== undefined
            ? period.kind === "daily"
              ? batched.daily
              : batched.weekly
            : await readStackAcresFarmBoard(profileId, period.kind, period.start);
        return { period, board: existing ? existing.board : periodBoard(profileId, period, facts) };
      }),
    );

    const lines = boards.flatMap(({ period, board }) =>
      board ? farmBoardLines(board, period.end) : [],
    );
    return { lines: sortFarmBoardLines(lines) };
  } catch (error) {
    console.error("stackacres.farm_board_read_failed", { profileId, error });
    return { lines: [] };
  }
}

/** `readFacts` is only called when a period has no board. Two first actions at once store one board. */
export async function storeFarmBoardBeforeAction(
  profileId: string,
  now: Date,
  readFacts: () => Promise<FarmBoardFacts>,
): Promise<void> {
  try {
    const periods = farmBoardPeriods(now);
    const stored = await Promise.all(
      periods.map((period) => readStackAcresFarmBoard(profileId, period.kind, period.start)),
    );
    const missing = periods.filter((_, i) => stored[i] === null);
    if (missing.length === 0) return;

    const facts = await readFacts();
    await Promise.all(
      missing.map(async (period) => {
        const board = periodBoard(profileId, period, facts);
        if (board) await drawStackAcresFarmBoard(profileId, period.kind, period.start, board);
      }),
    );
  } catch (error) {
    console.error("stackacres.farm_board_store_failed", { profileId, error });
  }
}

export async function recordFarmBoardEvents(
  profileId: string,
  events: readonly FarmEvent[],
  now: Date,
): Promise<void> {
  if (events.length === 0) return;
  // Everything is wrapped: this runs inside an action that has already settled.
  try {
    await Promise.all(
      farmBoardPeriods(now).map((period) =>
        advanceOnePeriod(profileId, period, events).catch((error) => {
          console.error("stackacres.farm_board_event_failed", { profileId, period: period.kind, error });
        }),
      ),
    );
  } catch (error) {
    console.error("stackacres.farm_board_events_failed", { profileId, error });
  }
}

async function advanceOnePeriod(
  profileId: string,
  period: FarmBoardPeriod,
  events: readonly FarmEvent[],
): Promise<void> {
  for (let attempt = 0; attempt < BOARD_WRITE_ATTEMPTS; attempt += 1) {
    const current = await readStackAcresFarmBoard(profileId, period.kind, period.start);
    if (!current) return;

    const advanced = advanceFarmBoard(current.board, events);
    if (advanced === current.board) return;

    const version = await writeStackAcresFarmBoard(
      profileId,
      period.kind,
      period.start,
      advanced,
      current.version,
    );
    if (version === null) continue;
    return;
  }
  console.error("stackacres.farm_board_event_lost_race", { profileId, period: period.kind, events });
}

type FarmBoardClaimOutcome =
  /** `unpaid` means the claim stands and its Gold is still owed. */
  | { readonly ok: true; readonly entry: FarmBoardEntry; readonly unpaid: boolean }
  | { readonly ok: false; readonly reason: "unknown" | "unfinished" | "already-claimed" | "conflict" | "paid-out" };

/**
 * The claim, its Town Influence and the Gold receipt are one write, then the receipt is paid. A failed payment
 * stays owed and is paid later, once.
 */
export async function claimFarmBoardReward(
  profileId: string,
  code: string,
  now: Date,
): Promise<FarmBoardClaimOutcome> {
  for (let attempt = 0; attempt < BOARD_WRITE_ATTEMPTS; attempt += 1) {
    // The code names its own period, so a daily line cannot be claimed against the weekly row.
    const period = periodForCode(code, now);
    if (!period) return { ok: false, reason: "unknown" };

    const current = await readStackAcresFarmBoard(profileId, period.kind, period.start);
    if (!current) return { ok: false, reason: "unknown" };

    const claim = claimFarmBoard(current.board, code);
    if (!claim.ok) return { ok: false, reason: claim.refusal };

    // Deleting a farm wipes its board but not the Gold it paid, so a new farm in its place would be paid again. Each
    // kind of job pays its own amount, which is how the ledger tells them apart.
    const paid = await goldMovesSince(profileId, BOARD_PAYOUT, `${period.start}T00:00:00.000Z`);
    if (paid.filter((gold) => gold === claim.entry.goldReward).length >= STACKACRES_SAVE_SLOT_COUNT) {
      return { ok: false, reason: "paid-out" };
    }

    const record = await recordStackAcresPayout({
      farmProfileId: profileId,
      kind: BOARD_PAYOUT,
      source: {
        type: "board",
        periodKind: period.kind,
        periodStart: period.start,
        version: current.version,
        next: claim.board,
        code,
        influence: claim.entry.influenceReward,
      },
      gross: claim.entry.goldReward,
      day: utcDayKey(now),
      fee: 0,
      now,
    });
    if (record.kind === "stale") throw payoutSaveGone();
    if (record.kind === "moved") continue;
    if (record.kind !== "recorded") break;

    try {
      await payStackAcresPayout(record.receipt, profileId);
    } catch (error) {
      console.error("stackacres.payout_unfinished", { receipt: record.receipt.id, error });
      return { ok: true, entry: claim.entry, unpaid: true };
    }
    return { ok: true, entry: claim.entry, unpaid: false };
  }
  return { ok: false, reason: "conflict" };
}

function periodForCode(code: string, now: Date): FarmBoardPeriod | null {
  const entry = farmBoardEntry(code);
  if (!entry) return null;
  const kind = slotPeriodKind(entry.slot);
  return farmBoardPeriods(now).find((period) => period.kind === kind) ?? null;
}
