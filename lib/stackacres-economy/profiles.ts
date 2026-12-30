/** Ten made-up players. Their routines and goals are assumptions, not observed behavior. */
import type { Profile, Purchase } from "./simulate";

const machine = (...ids: Extract<Purchase, { kind: "machine" }>["id"][]): Purchase[] => ids.map((id) => ({ kind: "machine", id }));
const sprinklers = (count: number): Purchase => ({ kind: "sprinklers", count });
const animal = (id: "hen" | "pig" | "cattle", count: number): Purchase => ({ kind: "animal", id, count });
const home = (count: number): Purchase => ({ kind: "home", count });
const NO_MARKET_ANIMALS = { hog: 0, steer: 0 };

export const PROFILES: readonly Profile[] = [
  {
    id: "new-farmer", label: "New Farmer", minutesPerDay: 20, sessions: 1, skill: "beginner",
    time: { farming: 0.7, fishing: 0.1, hunting: 0, shift: 0, chores: 0.2 }, beds: 40, marketAnimals: NO_MARKET_ANIMALS, claimsBoard: false,
    goals: [...machine("mill", "oven", "counter", "stew_pot")],
  },
  {
    id: "casual", label: "Casual Player", minutesPerDay: 30, sessions: 2, skill: "average",
    time: { farming: 0.5, fishing: 0.2, hunting: 0, shift: 0.1, chores: 0.2 }, beds: 80, marketAnimals: NO_MARKET_ANIMALS, claimsBoard: true,
    goals: [...machine("mill", "oven"), sprinklers(5), ...machine("counter", "stew_pot"), animal("hen", 3), home(1), { kind: "market" }],
  },
  {
    id: "dedicated", label: "Dedicated Farmer", minutesPerDay: 120, sessions: 4, skill: "experienced",
    time: { farming: 0.85, fishing: 0, hunting: 0, shift: 0, chores: 0.15 }, beds: 600, marketAnimals: NO_MARKET_ANIMALS, claimsBoard: true,
    goals: [sprinklers(10), ...machine("mill", "oven", "counter", "stew_pot"), sprinklers(20), { kind: "tool", id: "iron-shovel" }, sprinklers(30), { kind: "tool", id: "golden-spade" }],
  },
  {
    id: "livestock", label: "Livestock Specialist", minutesPerDay: 60, sessions: 4, skill: "average",
    time: { farming: 0.3, fishing: 0, hunting: 0, shift: 0, chores: 0.7 }, beds: 40, marketAnimals: { hog: 6, steer: 6 }, claimsBoard: true,
    goals: [animal("hen", 3), animal("pig", 3), animal("cattle", 3), ...machine("barn", "feed_silo", "dairy", "loom")],
  },
  {
    id: "fisherman", label: "Fisherman", minutesPerDay: 60, sessions: 2, skill: "experienced",
    time: { farming: 0.1, fishing: 0.8, hunting: 0, shift: 0, chores: 0.1 }, beds: 20, marketAnimals: NO_MARKET_ANIMALS, claimsBoard: true,
    goals: [...machine("stew_pot", "mill", "oven"), home(1), { kind: "market" }, home(3)],
  },
  {
    id: "chef", label: "Professional Chef", minutesPerDay: 60, sessions: 2, skill: "experienced",
    time: { farming: 0.3, fishing: 0.1, hunting: 0.1, shift: 0.4, chores: 0.1 }, beds: 100, marketAnimals: NO_MARKET_ANIMALS, claimsBoard: true,
    goals: [...machine("mill", "oven", "counter", "stew_pot"), sprinklers(5), { kind: "bakery" }, { kind: "lounge" }, { kind: "restaurant" }],
  },
  {
    id: "business-owner", label: "Business Owner", minutesPerDay: 45, sessions: 3, skill: "average",
    time: { farming: 0.4, fishing: 0, hunting: 0, shift: 0.4, chores: 0.2 }, beds: 100, marketAnimals: NO_MARKET_ANIMALS, claimsBoard: true,
    goals: [sprinklers(5), { kind: "bakery" }, { kind: "restaurant" }, { kind: "lounge" }, { kind: "market" }, ...machine("stew_pot"), home(5)],
  },
  {
    id: "entrepreneur", label: "Diversified Entrepreneur", minutesPerDay: 90, sessions: 3, skill: "experienced",
    time: { farming: 0.4, fishing: 0.2, hunting: 0.1, shift: 0.2, chores: 0.1 }, beds: 300, marketAnimals: { hog: 6, steer: 6 }, claimsBoard: true,
    goals: [sprinklers(10), ...machine("mill", "oven", "stew_pot", "counter"), animal("hen", 3), animal("cattle", 3), { kind: "bakery" }, home(5), { kind: "restaurant" }, { kind: "market" }, { kind: "lounge" }, home(12), { kind: "tool", id: "iron-shovel" }],
  },
  {
    id: "passive-investor", label: "Passive Investor", minutesPerDay: 15, sessions: 1, skill: "average",
    time: { farming: 0.5, fishing: 0, hunting: 0, shift: 0.4, chores: 0.1 }, beds: 100, marketAnimals: NO_MARKET_ANIMALS, claimsBoard: true,
    goals: [sprinklers(10), ...machine("stew_pot"), home(2), home(5), { kind: "bakery" }, home(10), { kind: "restaurant" }, home(17), { kind: "market" }],
  },
  {
    id: "optimizer", label: "Experienced Optimizer", minutesPerDay: 120, sessions: 6, skill: "expert",
    time: { farming: 0.7, fishing: 0.1, hunting: 0, shift: 0, chores: 0.2 }, beds: 1_440, marketAnimals: { hog: 6, steer: 6 }, claimsBoard: true,
    goals: [sprinklers(10), ...machine("mill", "oven", "counter", "stew_pot"), sprinklers(50), ...machine("barn"), { kind: "tool", id: "iron-shovel" }, home(17), { kind: "market" }, { kind: "bakery" }, { kind: "restaurant" }, { kind: "tool", id: "golden-spade" }],
  },
];
