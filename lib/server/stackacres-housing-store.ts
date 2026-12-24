import "server-only";
import { HOME_PRICE, HOURLY_RENT, RENT_HOUR_MS, isCityHome, type CityHome, type HOME_BLOCKS } from "@/lib/stackacres/housing";
import { creditGoldByProfile, debitGoldByProfile } from "./profile-store";
import { readStackAcresRevival } from "./stackacres-revival-store";
import { adminClient } from "./supabase-admin";

declare global {
  var __stackAcresRentalSchedule: Map<string, Map<CityHome, number>> | undefined;
}
const homes = globalThis.__stackAcresRentalSchedule ??= new Map<string, Map<CityHome, number>>();
const pending = new Set<string>();

/** Next payment time per home, expressed in real time on the server clock. */
export async function readCityHomes(profileId: string) {
  const db = adminClient();
  const schedule = new Map<CityHome, number>();
  if (db) {
    const { data, error } = await db.from("homestead_city_homes").select("home,purchased_at,paid_hours").eq("profile_id", profileId);
    if (error) throw new Error(error.message);
    for (const row of data) {
      if (isCityHome(row.home)) schedule.set(row.home, Date.parse(row.purchased_at) + (row.paid_hours + 1) * RENT_HOUR_MS);
    }
  } else {
    for (const [home, due] of homes.get(profileId) ?? []) schedule.set(home, due);
  }
  return { cityHomes: [...schedule.keys()], rentDueMs: schedule.size ? Math.min(...schedule.values()) : null };
}

export async function settleCityRent(profileId: string, now: Date): Promise<number> {
  const db = adminClient();
  if (db) {
    const { data, error } = await db.rpc("settle_homestead_rent", { p_profile_id: profileId, p_hourly: HOURLY_RENT });
    if (error) throw new Error(error.message);
    return data;
  }
  const schedule = homes.get(profileId);
  if (!schedule) return 0;
  // Reserve full hours synchronously so two tabs cannot both collect them.
  const prior = new Map<CityHome, number>();
  let total = 0;
  for (const [home, due] of schedule) {
    if (now.getTime() < due) continue;
    const hours = 1 + Math.floor((now.getTime() - due) / RENT_HOUR_MS);
    prior.set(home, due);
    schedule.set(home, due + hours * RENT_HOUR_MS);
    total += hours * HOURLY_RENT;
  }
  if (!total) return 0;
  try {
    if (!await creditGoldByProfile(profileId, total)) throw new Error("Could not deposit rent");
    return total;
  } catch (error) {
    for (const [home, due] of prior) schedule.set(home, due);
    throw error;
  }
}

export async function purchaseCityHome(profileId: string, home: CityHome, now: Date): Promise<"bought" | keyof typeof HOME_BLOCKS> {
  const db = adminClient();
  if (db) {
    const { data, error } = await db.rpc("buy_homestead_city_home", {
      p_profile_id: profileId, p_home: home, p_price: HOME_PRICE,
    });
    if (error) throw new Error(error.message);
    if (data === "bought" || data === "owned" || data === "locked" || data === "funds") return data;
    throw new Error("Unexpected home purchase result");
  }
  if ((await readStackAcresRevival(profileId)).shelter < 1) return "locked";
  const key = profileId + ":" + home;
  if (homes.get(profileId)?.has(home) || pending.has(key)) return "owned";
  pending.add(key);
  try {
    if (!(await debitGoldByProfile(profileId, HOME_PRICE))) return "funds";
    const owned = homes.get(profileId) ?? new Map<CityHome, number>();
    homes.set(profileId, owned.set(home, now.getTime() + RENT_HOUR_MS));
    return "bought";
  } finally {
    pending.delete(key);
  }
}
