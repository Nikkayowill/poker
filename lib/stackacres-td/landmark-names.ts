import { displayName } from "@/lib/stackacres/display-names";
import { SEED_SELLER } from "@/lib/stackacres/seed-seller";

/** What a building or landmark is called, by the tag its prop carries. Tags with no entry get no label. */
const TAG_NAMES: Readonly<Record<string, string>> = {
  barn: "Barn",
  workshop: "Workshop",
  farmhouse: "Farmhouse",
  well: "Well",
  dock: "Dock",
  signpost: "Town Board",
  trail: "Deep Woods Trail. Hunting Tags are sold at the Supply Store.",
  "supply-bus": "Supply Truck",
  inn: "City Inn & Lantern Lounge",
  tailor: "Tailor",
  grocery: "Grocery",
  bakery: "Bakery",
  restaurant: "Restaurant",
  "restaurant-desk": "Manager's Desk",
  "restaurant-fridge": "Fridge",
  "restaurant-prep": "Prep Board",
  "restaurant-cook": "Stove",
  "restaurant-plate": "Pass-Through Counter",
  noticeboard: "Notice Board",
  markethall: "Market Hall",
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

/** What the people who do a job for the farm are called, where a bare first name would not say who they are. */
const ROLES: Readonly<Record<string, string>> = {
  earl: "Earl, hired hand",
  [SEED_SELLER]: "Cora, seed seller",
};

function titleCase(name: string): string {
  return displayName(name);
}

/** The name for a prop tag, or null when the thing is not a landmark. */
export function nameOfTag(tag: string): string | null {
  const direct = TAG_NAMES[tag];
  if (direct) return direct;
  // A townsfolk's house or its door: "home:mabel", "door:mabel".
  const [kind, who] = tag.split(":");
  if ((kind === "home" || kind === "door") && who) return who === "manager" ? "Market Manager's House" : `${titleCase(who)}'s House`;
  return null;
}

/** The name for a person standing on the map. */
export function nameOfPerson(id: string): string {
  return ROLES[id] ?? titleCase(id);
}
