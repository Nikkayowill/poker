import "server-only";
import { HOME_PRICE, isCityHome, type CityHome, type HOME_BLOCKS } from "@/lib/stackacres/housing";
import { debitGoldByProfile } from "./profile-store";
import { readStackAcresRevival } from "./stackacres-revival-store";
import { adminClient } from "./supabase-admin";

declare global {
  var __stackAcresHomes: Map<string, Set<CityHome>> | undefined;
}
const homes = globalThis.__stackAcresHomes ??= new Map<string, Set<CityHome>>();
const pending = new Set<string>();

export async function readCityHomes(profileId: string): Promise<CityHome[]> {
  const db = adminClient();
  if (!db) return [...(homes.get(profileId) ?? [])];
  const { data, error } = await db.from("homestead_city_homes").select("home").eq("profile_id", profileId);
  if (error) throw new Error(error.message);
  return data.map(row => row.home).filter(isCityHome);
}

export async function purchaseCityHome(profileId: string, home: CityHome): Promise<"bought" | keyof typeof HOME_BLOCKS> {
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
    const owned = homes.get(profileId) ?? new Set<CityHome>();
    homes.set(profileId, owned.add(home));
    return "bought";
  } finally {
    pending.delete(key);
  }
}
