import "server-only";

/**
 * Landing a fish and eating food for energy.
 */

import { biteFor, type CastReport, settledHookedAt } from "../stackacres-fishing";
import { ensureProfile } from "../profile-store";
import {
  applyEnergyDelta,
  ENERGY_MAX,
  energyAt,
  FISHING_CAST_ENERGY,
  FOOD_ENERGY,
  type FoodItem,
  isFoodItem,
  TOO_TIRED_TO_FISH,
} from "@/lib/stackacres/energy";
import { adjustStackAcresInventory, eatStackAcresFood as eatStackAcresFoodRow, readStackAcresEnergy } from "../stackacres-store";
import { type Bite, FISHING_BAIT_ITEM } from "@/lib/stackacres/fishing";
import { readStackAcresSkillXp } from "../stackacres-skill-store";
import { catchNews } from "@/lib/stackacres/fish-log";
import { SKILL_XP } from "@/lib/stackacres/skills";
import { recordStackAcresCatch } from "../stackacres-fish-log-store";
import { MACHINE_ITEM_CATALOGUE } from "@/lib/stackacres/machine-items";
import {
  fishLogOrEmpty,
  fitnessDrain,
  grantSkillXp,
  moveStackAcresEnergy,
  recordFarmEvents,
  refusal,
  StackAcresRequestError,
  type StackAcresView,
  view,
  lost,
} from "./core";
import type { StackAcresActionResult } from "./runner";

/**
 * The fish was settled at the bite and is worked out again here (./stackacres-fishing.ts), never taken from the
 * client. `report.cast` (0 to 1) is the player's own reported skill and only moves the odds.
 */
export async function catchStackAcresFish(
  token: string,
  report: CastReport & { hookedAt?: number },
  now = new Date(),
): Promise<StackAcresActionResult> {
  const { bait } = report;
  const profile = await ensureProfile(token);
  const castEnergy = await fitnessDrain(profile.id, FISHING_CAST_ENERGY);
  const spent = await moveStackAcresEnergy(profile.id, -castEnergy, now);
  if (!spent) {
    throw await refusal(profile.id, now, TOO_TIRED_TO_FISH);
  }
  const refundEnergy = () => moveStackAcresEnergy(profile.id, castEnergy, now).catch(lost("cast energy"));
  if (bait) {
    let baitLeft: number | null;
    try {
      baitLeft = await adjustStackAcresInventory(profile.id, FISHING_BAIT_ITEM, -1);
    } catch (error) {
      await refundEnergy();
      throw error;
    }
    if (baitLeft === null) {
      await refundEnergy();
      throw await refusal(profile.id, now, "You have no radishes for bait.");
    }
  }
  let bite: Bite;
  let news: "new" | "record" | null;
  try {
    const [skills, log] = await Promise.all([readStackAcresSkillXp(profile.id), fishLogOrEmpty(profile.id)]);
    bite = biteFor(profile.id, skills.fishing, report, settledHookedAt(report.hookedAt, now.getTime()));
    news = catchNews(log, bite.species, bite.length);
  } catch (error) {
    if (bait) await adjustStackAcresInventory(profile.id, FISHING_BAIT_ITEM, 1).catch(lost("bait"));
    await refundEnergy();
    throw error;
  }
  const { species } = bite;
  try {
    await adjustStackAcresInventory(profile.id, species, 1);
  } catch (error) {
    if (bait) await adjustStackAcresInventory(profile.id, FISHING_BAIT_ITEM, 1).catch(lost("bait"));
    await refundEnergy();
    throw error;
  }
  await Promise.all([
    recordFarmEvents(profile.id, [{ kind: "fish-caught", species }], now),
    grantSkillXp(profile.id, "fishing", SKILL_XP.fish),
    // The fish is in the bag either way. A hiccup here only costs a line in the log.
    recordStackAcresCatch(profile.id, species, bite.length).catch((error) => console.error("stackacres.fish_log_failed", { profileId: profile.id, species, error })),
  ]);
  return { ...(await view(profile, now)), fishCaught: { ...bite, news } };
}

/** The food debit and the energy credit are one transaction (`eat_homestead_food`). */
export async function eatStackAcresFoodAction(
  token: string,
  itemInput: string,
  now = new Date(),
): Promise<StackAcresView> {
  if (!isFoodItem(itemInput)) throw new StackAcresRequestError("You can't eat that.", 400);
  const item: FoodItem = itemInput;
  const profile = await ensureProfile(token);

  for (let attempt = 0; attempt < 3; attempt += 1) {
    const stored = await readStackAcresEnergy(profile.id);
    if (energyAt(stored, now) >= ENERGY_MAX) {
      throw await refusal(profile.id, now, "You're full of energy already.");
    }
    const next = applyEnergyDelta(stored, FOOD_ENERGY[item], now);
    if (!next) break;
    const eaten = await eatStackAcresFoodRow(profile.id, item, stored?.version ?? 0, next);
    if (eaten === "eaten") return view(profile, now);
    if (eaten === "no-food") {
      throw await refusal(profile.id, now, `You don't have any ${MACHINE_ITEM_CATALOGUE[item].label} to eat.`);
    }
  }
  throw await refusal(profile.id, now, "That moved on.");
}
