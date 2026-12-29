import { displayName } from "@/lib/stackacres/display-names";
import { SEED_SELLER } from "@/lib/stackacres/seed-seller";

const TAG_NAMES: Readonly<Record<string, string>> = {
  barn: "Barn",
  "ray-shop": "Ray's Shop",
  workshop: "Workshop",
  "barn:yard": "Ray's Shop",
  "workshop:yard": "Workshop",
  "seeds:yard": "Seed Stall",
  farmhouse: "Farmhouse",
  well: "Well",
  "old-coop": "Old Coop",
  dock: "Dock",
  signpost: "Supply Board",
  trail: "Deep Woods Trail. Hunting Tags are sold at Ray's Shop.",
  "supply-bus": "Supply Truck",
  inn: "City Inn & Lantern Lounge",
  tailor: "Tailor",
  grocery: "Market",
  "customer-service": "Customer Service",
  bakery: "Bakery",
  mall: "Shopping Centre",
  icecream: "Ice Cream",
  restaurant: "Restaurant",
  "restaurant-desk": "Manager's Desk",
  "restaurant-fridge": "Fridge",
  "restaurant-prep": "Prep Board",
  "restaurant-cook": "Stove",
  "restaurant-plate": "Pass-Through Counter",
  noticeboard: "Notice Board",
  markethall: "Clock Tower",
  chapel: "Chapel",
  mill: "Mill",
  gym: "Gym",
  postoffice: "Post Office",
  elevator: "Grain Elevator",
  generalstore: "General Store",
  salebarn: "Sale Barn",
  "postoffice-counter": "Post Counter",
  "elevator-counter": "Grain Counter",
  "generalstore-counter": "Store Counter",
  "salebarn-counter": "Sale Barn Counter",
  firestation: "Fire Station",
  policestation: "Police Station",
};

const ROLES: Readonly<Record<string, string>> = {
  earl: "Earl, hired hand",
  [SEED_SELLER]: "Cora, seed seller",
};

function titleCase(name: string): string {
  return displayName(name);
}

export function nameOfTag(tag: string): string | null {
  const direct = TAG_NAMES[tag];
  if (direct) return direct;
  const [kind, who] = tag.split(":");
  if ((kind === "home" || kind === "door") && who) return who === "manager" ? "Market Manager's House" : `${titleCase(who)}'s House`;
  return null;
}

export function nameOfPerson(id: string): string {
  return ROLES[id] ?? titleCase(id);
}
