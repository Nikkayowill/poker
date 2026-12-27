import "server-only";
import { utcDayKey } from "@/lib/missions/period";
import { gameDayAt, gameHourAt } from "@/lib/stackacres/clock";
import type { StackAcresInventory } from "@/lib/stackacres/inventory";
import type { MachineItemId } from "@/lib/stackacres/machine-items";
import {
  busFull,
  busHasLeft,
  busPhaseAt,
  departure,
  drawManifest,
  freshBus,
  loadedOf,
  roomFor,
  shelvesBare,
  type BusFacts,
  type StackAcresSupplyBusView,
} from "@/lib/stackacres/supply-bus";
import { payoutSaveGone, payStackAcresPayout, recordStackAcresPayout, type PayoutReceipt } from "./stackacres-payout-store";
import { readStackAcresInventory } from "./stackacres-store";
import { drawBus, loadBus, readRecentBuses, type BusRow } from "./stackacres-supply-bus-store";

/**
 * A read never writes: `supplyBusView` shows the bus, and `storeSupplyBusBeforeAction` stores it ahead of an
 * action.
 */

export interface BusFarm {
  readonly facts: BusFacts;
  readonly plots: number;
}

function gameNow(now: Date, offset: number): { day: number; hour: number } {
  return { day: gameDayAt(now.getTime(), offset), hour: gameHourAt(now.getTime(), offset) };
}

/** `rows` are the farm's recent buses, newest first. */
export function supplyBusView(
  profileId: string,
  rows: readonly BusRow[],
  farm: BusFarm,
  inventory: StackAcresInventory,
  offset: number,
  now: Date,
  ownsMarket: boolean,
): StackAcresSupplyBusView | null {
  const { day, hour } = gameNow(now, offset);
  const phase = busPhaseAt(day, hour);
  // A bus loaded before the Market was theirs still gets sent off and paid; nothing new is drawn.
  if (!ownsMarket && !rows.some((row) => row.bus.status === "open")) return null;
  const current = rows.find((row) => row.cycle === phase.cycle)?.bus ?? freshBus(drawManifest(profileId, phase.cycle, farm.facts, farm.plots));
  const last = rows.find((row) => row.cycle < phase.cycle && row.bus.status !== "open") ?? null;
  return {
    cycle: phase.cycle,
    lines: current.manifest.map((line) => ({ item: line.item, need: line.quantity, loaded: loadedOf(current, line.item), held: inventory[line.item] ?? 0 })),
    full: busFull(current),
    unsettled: rows.some((row) => row.cycle < phase.cycle && row.bus.status === "open"),
    last: last ? { status: last.bus.status === "full" ? "full" : "short", paid: last.bus.paid } : null,
    bareShelves: ownsMarket && shelvesBare(last?.bus ?? null),
  };
}

/** Runs ahead of every action, so each thing is read only once the one before it says it is needed. */
export async function storeSupplyBusBeforeAction(
  profileId: string,
  now: Date,
  read: { clockOffset: () => Promise<number>; ownsMarket: () => Promise<boolean>; farm: () => Promise<BusFarm> },
): Promise<void> {
  try {
    const { day, hour } = gameNow(now, await read.clockOffset());
    const phase = busPhaseAt(day, hour);
    if (phase.kind === "coming" && phase.daysAway > 1) return;
    const rows = await readRecentBuses(profileId, 1);
    if (rows[0]?.cycle === phase.cycle) return;
    if (!(await read.ownsMarket())) return;
    const farm = await read.farm();
    await drawBus(profileId, phase.cycle, freshBus(drawManifest(profileId, phase.cycle, farm.facts, farm.plots)));
  } catch (error) {
    console.error("stackacres.supply_bus_store_failed", { profileId, error });
  }
}

type LoadResult = { ok: true; loaded: number } | { ok: false; reason: "not-here" | "not-wanted" | "none-to-load" | "busy" };

export async function loadSupplyBus(
  profileId: string,
  farm: BusFarm,
  item: MachineItemId,
  quantity: number,
  offset: number,
  now: Date,
): Promise<LoadResult> {
  const { day, hour } = gameNow(now, offset);
  const phase = busPhaseAt(day, hour);
  if (phase.kind !== "here") return { ok: false, reason: "not-here" };
  const row = await drawBus(profileId, phase.cycle, freshBus(drawManifest(profileId, phase.cycle, farm.facts, farm.plots)));
  if (row.bus.status !== "open") return { ok: false, reason: "not-here" };
  const room = roomFor(row.bus, item);
  if (room === 0) return { ok: false, reason: "not-wanted" };
  const held = (await readStackAcresInventory(profileId))[item] ?? 0;
  const amount = Math.min(room, quantity, held);
  if (amount <= 0) return { ok: false, reason: "none-to-load" };

  const load = await loadBus(profileId, phase.cycle, item, amount, row.version);
  if (load === "stale") throw payoutSaveGone();
  if (load === "short") return { ok: false, reason: "none-to-load" };
  if (load === "moved") return { ok: false, reason: "busy" };
  return { ok: true, loaded: amount };
}

/** Closing a bus, its Town Influence and the receipt are one write. `unpaid` means a receipt is still owed. */
export async function settleSupplyBuses(
  profileId: string,
  offset: number,
  now: Date,
): Promise<{ settled: number; gold: number; unpaid?: true }> {
  const { day, hour } = gameNow(now, offset);
  const receipts: PayoutReceipt[] = [];
  // A load landing at the same moment moves the bus's version, so read it again.
  for (let attempt = 0, moved = true; attempt < 3 && moved; attempt += 1) {
    moved = false;
    const rows = await readRecentBuses(profileId, 6);
    for (const row of rows.filter((entry) => entry.bus.status === "open" && busHasLeft(entry.cycle, day, hour))) {
      const { status, gold, influence } = departure(row.bus);
      const record = await recordStackAcresPayout({
        farmProfileId: profileId,
        kind: "stackacres_supply_bus",
        source: { type: "bus", cycle: row.cycle, version: row.version, status, influence },
        gross: gold,
        day: utcDayKey(now),
        fee: 0,
        now,
      });
      if (record.kind === "stale") throw payoutSaveGone();
      if (record.kind === "recorded") receipts.push(record.receipt);
      else moved = true;
    }
  }

  let unpaid: true | undefined;
  for (const receipt of receipts) {
    try {
      await payStackAcresPayout(receipt, profileId);
    } catch (error) {
      console.error("stackacres.payout_unfinished", { receipt: receipt.id, error });
      unpaid = true;
    }
  }
  return { settled: receipts.length, gold: receipts.reduce((sum, receipt) => sum + receipt.gross, 0), ...(unpaid && { unpaid }) };
}
