import type { StackAcresContractRow } from "./contracts";
import { displayName } from "./display-names";
import type { FirstDaysState } from "./first-days";
import type { FarmGoal } from "./goal";
import { supplyInstitutionOf } from "./institutions";
import { machineItemLabel } from "./machine-items";
import { neighboursPage, type PersonRow } from "./people-page";
import type { TalkRecord } from "./talk/memory";

export const GOAL_NOTE_ID = "sa-goal-note";

export interface RayLead {
  id: string;
  name: string;
  line: string;
}

interface Community {
  day: number;
  people: readonly PersonRow[];
  record: TalkRecord;
  caughtFish: boolean;
  bakedBread: boolean;
  contract: StackAcresContractRow | null;
}

/** Give a neighbour with new things to say first chance, then make an introduction that fits this farm. */
export function rayLead(state: FirstDaysState | null, community: Community): RayLead | null {
  if (!state || state.hidden || !state.done.includes("pick")) return null;
  const { day, people, record, caughtFish, bakedBread, contract } = community;
  const heard = state.rayNews?.heard ?? [];
  const leads: RayLead[] = [];
  for (const person of people) {
    if (person.id === "ray" || !person.story?.waiting) continue;
    const where = person.about.split(" · ")[1] ?? "town";
    leads.push({
      id: `story:${person.id}:${person.story.told}`,
      name: person.name,
      line: `You know who’s ready to open up a little? ${person.name}. I’d try ${where}.`,
    });
  }
  for (const neighbour of neighboursPage(record, day).met) {
    if (!neighbour.waiting) continue;
    const where = neighbour.about.split(" · ")[1] ?? "the General Store";
    leads.push({
      id: `news:${neighbour.id}:${record[neighbour.id].matter.told}`,
      name: neighbour.name,
      line: `I hear ${neighbour.name} has more to tell you. You might catch up around ${where}.`,
    });
  }

  const introduce = (id: string, line: string) => {
    if (record[id]?.talks || people.some(person => person.id === id && person.points > 0)) return;
    leads.push({ id: `meet:${id}`, name: displayName(id), line });
  };
  if (contract?.status === "open") {
    const goods = machineItemLabel(contract.item, contract.quantity);
    if (supplyInstitutionOf(contract.item) === "shelter") {
      introduce("ada", `That order for ${goods} goes to the shelter. Ada’s often at the hall. She knows what it’s like to stay there.`);
    } else {
      introduce("quinn", `That order for ${goods} is for the Market. Quinn runs the place. You’ll often find Quinn by the notice board.`);
    }
  }
  if (caughtFish) introduce("jonah", "You and Jonah would get along. He fishes down by the quay. Ask him about the water sometime.");
  if (bakedBread) introduce("maya", `That loaf of yours reminds me of ${displayName("maya")}’s. You two could talk bread all morning at the bakery.`);
  introduce("dev", "Dev and I still argue about soil. Now you’ve brought in a crop, I reckon he’d like your side of it. He’s often at the allotments.");

  // Keep today's clue on the People page only while the person or order still fits.
  if (state.rayNews?.day === day) return leads.find(lead => lead.id === heard.at(-1)) ?? null;
  return leads.find(lead => !heard.includes(lead.id)) ?? null;
}

export interface RayNote {
  id: string;
  label: string;
  text: string;
  automatic: boolean;
}

/** Teaching ends with the first watered bed. After the first harvest Ray only brings local news. */
export function rayNote(state: FirstDaysState | null, goal: FarmGoal | null, lead: RayLead | null, day: number, controls: "manual" | "smart" | "touch"): RayNote | null {
  if (!state || state.hidden) return null;
  if (state.done.includes("pick")) {
    if (!lead || state.rayNews?.day === day) return null;
    return { id: lead.id, label: `About ${lead.name}`, text: lead.line, automatic: false };
  }
  if (!goal) return null;
  const lesson = !state.done.includes("water") && ["letter", "clear", "dig", "plant", "water"].includes(goal.id);
  if (!lesson) return { id: goal.id, label: "Ray’s hint", text: `${goal.label}. ${goal.hint}`, automatic: false };

  const instructions: Record<string, string> = controls === "manual" ? {
    clear: "Click a green tuft west of the house. I’ve marked one for you.",
    dig: "Choose the Hoe in the bottom row. Click a clear patch of grass to dig a bed.",
    plant: "Choose Seeds and click the bed. Click Seeds again to choose a different crop.",
    water: "Choose the watering can and click your planted bed. The well refills your can. Watered beds grow overnight.",
  } : {
    dig: controls === "smart"
      ? "Click clear grass close by. Smart picks the hoe, or you can choose a tool in the bottom row."
      : "Tap clear grass close by. Your kit picks the hoe. Hold the pouch to choose a tool yourself.",
    plant: "Tap the bed to plant a seed. The pouch shows how many you have left.",
    water: "Tap the planted bed. Your kit picks the can. The well refills it, and watered beds grow overnight.",
  };
  return { id: goal.id, label: goal.id === "water" ? "Water your seeds" : goal.label, text: instructions[goal.id] ?? goal.hint, automatic: true };
}
