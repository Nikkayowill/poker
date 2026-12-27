/** Who works at the grocery and who shops there. */

import type { Job } from "./work-board";
import type { WorkerProfile } from "./work-crew";
import type { Post } from "./worksite";

export interface StorePerson {
  name: string;
  label: string;
  job: Job;
  profile: WorkerProfile;
}

export interface StaffMember extends StorePerson {
  post: Post;
}

export const STORE_PEOPLE: readonly StorePerson[] = [
  { name: "june", label: "June, cashier", job: "cashier", profile: { walk: 1, hands: 0.9, endurance: 140_000, traits: ["steady"] } },
  { name: "omar", label: "Omar, cashier", job: "cashier", profile: { walk: 1, hands: 1, endurance: 110_000, traits: ["brisk"] } },
  { name: "nell", label: "Nell, cashier", job: "cashier", profile: { walk: 0.9, hands: 1, endurance: 120_000, traits: [] } },
  { name: "theo", label: "Theo, cashier", job: "cashier", profile: { walk: 1.05, hands: 1.05, endurance: 115_000, traits: [] } },
  { name: "ravi", label: "Ravi, cashier", job: "cashier", profile: { walk: 1, hands: 0.85, endurance: 100_000, traits: ["brisk"] } },
  { name: "noor", label: "Noor, cashier", job: "cashier", profile: { walk: 1, hands: 1, endurance: 160_000, traits: ["steady"] } },
  { name: "lucia", label: "Lucia, cashier", job: "cashier", profile: { walk: 1, hands: 1.15, endurance: 120_000, traits: [] } },
  { name: "rosa", label: "Rosa, produce", job: "produce", profile: { walk: 0.95, hands: 1, endurance: 120_000, traits: [] } },
  { name: "ines", label: "Ines, produce", job: "produce", profile: { walk: 1, hands: 0.95, endurance: 140_000, traits: ["steady"] } },
  { name: "kofi", label: "Kofi, produce", job: "produce", profile: { walk: 1, hands: 1.1, endurance: 110_000, traits: [] } },
  { name: "sade", label: "Sade, produce", job: "produce", profile: { walk: 0.9, hands: 0.95, endurance: 130_000, traits: [] } },
  { name: "otto", label: "Otto, produce", job: "produce", profile: { walk: 1.2, hands: 1, endurance: 150_000, traits: ["dawdler"] } },
  { name: "dale", label: "Dale, stock", job: "stocker", profile: { walk: 1.1, hands: 1, endurance: 150_000, traits: ["overworker"] } },
  { name: "cole", label: "Cole, stock", job: "stocker", profile: { walk: 1, hands: 1, endurance: 130_000, traits: [] } },
  { name: "wren", label: "Wren, stock", job: "stocker", profile: { walk: 0.9, hands: 0.9, endurance: 120_000, traits: ["overworker"] } },
  { name: "zeke", label: "Zeke, stock", job: "stocker", profile: { walk: 1.05, hands: 1.1, endurance: 100_000, traits: [] } },
];

const BY_NAME = new Map(STORE_PEOPLE.map((person) => [person.name, person]));

export function storePerson(name: string): StorePerson | undefined {
  return BY_NAME.get(name);
}

export const STARTING_CREW: readonly string[] = ["june", "omar", "rosa", "dale"];

export const MAX_STOCKERS = 3;

export function staffAtPosts(names: readonly string[], tills: number, counters: number): StaffMember[] {
  const out: StaffMember[] = [];
  let till = 0;
  let counter = 0;
  let stockers = 0;
  for (const name of names) {
    const person = BY_NAME.get(name);
    if (!person) continue;
    if (person.job === "cashier" && till < tills) out.push({ ...person, post: { at: "till", till: till++ } });
    else if (person.job === "produce" && counter < counters) out.push({ ...person, post: { at: "produce", counter: counter++ } });
    else if (person.job === "stocker" && stockers < MAX_STOCKERS) {
      stockers++;
      out.push({ ...person, post: { at: "stockroom" } });
    }
  }
  return out;
}

export const STORE_STAFF: readonly StaffMember[] = staffAtPosts(["june", "omar", "nell", "theo", "rosa", "ines", "kofi", "dale", "cole"], 4, 3);

export const STORE_SHOPPERS: readonly string[] = [
  "mabel", "priya", "gus", "hank", "lena", "tomas", "ada", "bruno", "cora", "dev", "elsie", "felix", "gemma", "hugo", "iris",
  "jonah", "kiko", "luis", "maya", "ned", "olive", "pablo", "quinn", "rhea", "sam", "tilly", "uma", "vince", "winnie", "yusuf",
];

export const STAFF_SPRITES: readonly string[] = STORE_PEOPLE.map((s) => s.name);
