import "server-only";
import { heldMemory } from "./stackacres-memory";
import { randomUUID } from "node:crypto";
import { stackacresExchangeDay } from "@/lib/stackacres/exchange";
import { HOME_LIMIT, HOME_PRICE, HOURLY_RENT, RENT_HOLDS_HOURS, RENT_HOUR_MS, type CityHome, type HOME_BLOCKS } from "@/lib/stackacres/housing";
import { creditGoldByProfileLedgered, findStakeToRefund, spendConfirmedGoldByProfile } from "./profile-store";
import { readPlayerLimits } from "./stackacres-player-limits";
import { readStackAcresRevival } from "./stackacres-revival-store";
import { adminClient } from "./supabase-admin";

interface Rental {
  home: CityHome;
  order_id: string;
  purchased_at: string | null;
  paid_hours: number;
  pending_hours: number | null;
}

const rentals = heldMemory("Rentals", () => new Map<string, Rental>());
const table = "homestead_city_homes";
const columns = "home,order_id,purchased_at,paid_hours,pending_hours";

function homesInMemory(profileId: string): Rental[] {
  return [...rentals.entries()].flatMap(([key, row]) => (key.startsWith(profileId + ":") && row.purchased_at ? [row] : []));
}

/** Memory mode only. */
export function ownedHomeCount(profileId: string): number {
  return homesInMemory(profileId).length;
}

async function ownedHomes(profileId: string): Promise<Rental[]> {
  const db = adminClient();
  if (!db) return homesInMemory(profileId);
  const { data, error } = await db.from(table).select(columns).eq("profile_id", profileId).not("purchased_at", "is", null);
  if (error) throw new Error(error.message);
  return data;
}

export async function readCityHomes(profileId: string) {
  const rows = await ownedHomes(profileId);
  const due = rows.map(row => Date.parse(row.purchased_at!) + (row.paid_hours + 1) * RENT_HOUR_MS);
  return { cityHomes: rows.map(row => row.home), rentDueMs: due.length ? Math.min(...due) : null };
}

/** Persist the order before charging. Retrying an interrupted grant reuses its ledger key. */
async function reserveOrder(profileId: string, home: CityHome): Promise<Rental> {
  const db = adminClient();
  if (!db) {
    const key = profileId + ":" + home;
    const row = rentals.get(key) ?? { home, order_id: randomUUID(), purchased_at: null, paid_hours: 0, pending_hours: null };
    rentals.set(key, row);
    return row;
  }
  const { error } = await db.from(table).upsert({ profile_id: profileId, home }, {
    onConflict: "profile_id,home", ignoreDuplicates: true,
  });
  if (error) throw new Error(error.message);
  const result = await db.from(table).select(columns).eq("profile_id", profileId).eq("home", home).single();
  if (result.error) throw new Error(result.error.message);
  return result.data;
}

/** Only advance the exact order and payment period we read. In memory each update replaces the row. */
async function advance(profileId: string, row: Rental, patch: Partial<Pick<Rental, "purchased_at" | "pending_hours" | "paid_hours">>) {
  const db = adminClient();
  if (!db) {
    const key = profileId + ":" + row.home;
    const current = rentals.get(key);
    if (current?.order_id !== row.order_id || current.paid_hours !== row.paid_hours ||
        current.pending_hours !== row.pending_hours || current.purchased_at !== row.purchased_at) return false;
    rentals.set(key, { ...row, ...patch });
    return true;
  }
  let query = db.from(table).update(patch).eq("profile_id", profileId).eq("order_id", row.order_id).eq("paid_hours", row.paid_hours);
  if (!row.purchased_at) query = query.is("purchased_at", null);
  query = row.pending_hours === null ? query.is("pending_hours", null) : query.eq("pending_hours", row.pending_hours);
  const { data, error } = await query.select("order_id");
  if (error) throw new Error(error.message);
  return data.length === 1;
}

const orderKey = (row: Rental) => `city-home:${row.order_id}`;

export async function purchaseCityHome(profileId: string, home: CityHome, now: Date): Promise<"bought" | keyof typeof HOME_BLOCKS> {
  if ((await readStackAcresRevival(profileId)).shelter < 1) return "locked";
  const row = await reserveOrder(profileId, home);
  if (row.purchased_at) return "owned";
  // An order already paid for is always finished, whatever the player has bought since.
  const [{ homesElsewhere }, here] = await Promise.all([readPlayerLimits(profileId, stackacresExchangeDay(now)), ownedHomes(profileId)]);
  if (here.length + homesElsewhere >= HOME_LIMIT && !(await findStakeToRefund(profileId, orderKey(row)))) return "limit";
  const paid = await spendConfirmedGoldByProfile(profileId, HOME_PRICE, orderKey(row), "stackacres_buy_home");
  if (!paid) return "funds";
  return await advance(profileId, row, { purchased_at: now.toISOString() }) ? "bought" : "owned";
}

export async function settleCityRent(profileId: string, now: Date): Promise<number> {
  const rows = await ownedHomes(profileId);
  const amounts = await Promise.all(rows.map(async (row) => {
    // Freeze the end of the period before crediting. Even a retry days later
    // must finish the same period before it can collect any newer hours.
    const through = row.pending_hours ?? Math.floor((now.getTime() - Date.parse(row.purchased_at!)) / RENT_HOUR_MS);
    if (through <= row.paid_hours) return 0;
    if (row.pending_hours === null && !await advance(profileId, row, { pending_hours: through })) return 0;
    const amount = Math.min(through - row.paid_hours, RENT_HOLDS_HOURS) * HOURLY_RENT;
    const key = `city-rent:${row.order_id}:${through}`;
    const paid = await creditGoldByProfileLedgered(profileId, amount, key, "stackacres_rent");
    if (!paid.success) throw new Error("Could not deposit rent");
    await advance(profileId, { ...row, pending_hours: through }, { paid_hours: through, pending_hours: null });
    return paid.alreadyApplied ? 0 : amount;
  }));
  return amounts.reduce((total, amount) => total + amount, 0);
}
