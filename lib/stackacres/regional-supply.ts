import { STACKACRES_CROPS, type StackAcresCrop } from "./catalogue";
import { itemSellPrice } from "./items";
import { calendar, comfortable, crops, regions, type Region } from "./regional";
import { forecast } from "./weather";

export function offer(profile: string, crop: StackAcresCrop, region: Region, departure: number) {
  const supplier = regions[region];
  const { condition, temperature } = forecast(profile, departure, region);
  const specialty = crops[crop][2] === region;
  const suitable = comfortable(crop, temperature);
  const delayed = condition === "Storm" || condition === "Frost";
  const quantity = Math.max(1, Math.floor(supplier.capacity * (specialty ? 1 : 0.5) *
    (suitable ? 1 : 0.45) * (condition === "Heatwave" || delayed ? 0.65 : 1)));
  const wholesale = Math.max(1, Math.ceil(itemSellPrice(crop) * (1 + (specialty ? 0 : 0.12) + (suitable ? 0 : 0.15))));
  return { crop, region, condition, quantity, wholesale, freight: supplier.freight, arrival: departure + (delayed ? 2 : 1) };
}

// Rotating household baskets plus the bakery, diner and feed mill.
export function demand(crop: StackAcresCrop, day: number) {
  const households = 1 + ((day + STACKACRES_CROPS.indexOf(crop)) % 3 + 3) % 3;
  const winter = calendar(day).season === 3;
  const business = ["wheat", "corn"].includes(crop) ? 2 :
    ["onion", "potato", "carrot", "cabbage"].includes(crop) ? (winter ? 3 : 1) :
    winter ? 1 : 2;
  return { households, business };
}

export function dailyNeed(crop: StackAcresCrop, day: number) {
  const { households, business } = demand(crop, day);
  return households + business;
}

// NPC lots rotate every three mornings. Replay the two most recent departures
// from the persisted farm clock. Each arrival replaces the previous fresh lot.
export function npcLine(profile: string, crop: StackAcresCrop, day: number) {
  const region = crops[crop][2];
  const phase = STACKACRES_CROPS.indexOf(crop) % 3;
  const departure = day - ((day + phase) % 3 + 3) % 3;
  const latest = offer(profile, crop, region, departure);
  const current = latest.arrival <= day ? latest : offer(profile, crop, region, departure - 3);
  const next = latest.arrival > day ? latest : offer(profile, crop, region, departure + 3);
  let stock = current.quantity;
  for (let d = current.arrival; d <= day; d++) stock = Math.max(0, stock - dailyNeed(crop, d));
  return { stock, next };
}

export function npcStock(profile: string, day: number) {
  return Object.fromEntries(STACKACRES_CROPS.map(crop => [crop, npcLine(profile, crop, day).stock]));
}

// The regional spot price is independent of what an owner puts on their own shelves.
// Keep staple prices stable to protect starter earnings and mill input costs.
export function marketQuote(profile: string, crop: StackAcresCrop, day: number) {
  const need = dailyNeed(crop, day);
  const { stock } = npcLine(profile, crop, day);
  const base = itemSellPrice(crop);
  const change = base < 10 ? 0 : Math.min(0.12, Math.max(-0.12, (need - stock) * 0.04));
  const price = base + Math.trunc(base * change);
  return { price, need, stock, shortage: Math.max(0, need - stock) };
}
