import type { FishingWater } from "@/lib/stackacres/fishing";
import { BANKS, type FishingBank } from "@/lib/stackacres/fishing-trips";

/** The book stores the same shore key for all off-dock catches. */
export function fishingBankLabel(bank: FishingBank, water: FishingWater) {
  if (bank === "shore") return water === "harbour" ? "City bank" : "Inland bank";
  return BANKS[bank];
}
