import "server-only";

/**
 * Landing a fish and eating food for energy.
 */

import { z } from "zod";
import { isCookingFire, isPlaced } from "@/lib/stackacres/empire-buildings";
import { isPlacedInHouse } from "@/lib/stackacres/house-layout";
import { readStackAcresHouse } from "../stackacres-house-store";
import { listEmpireBuildings } from "../stackacres-empire-building-store";
import { lunchRecipe, LUNCH_ENERGY, type LunchAction } from "@/lib/stackacres/lunch";
import { changeLunch } from "../stackacres-tables/energy";
import { biteFor, type CastReport } from "../stackacres-fishing";
import { claimStackAcresIntent, completeStackAcresIntent, releaseStackAcresIntent } from "../stackacres-intent-store";
import { gameHourAt } from "@/lib/stackacres/clock";
import { readStackAcresClockOffset } from "../stackacres-clock-store";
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
import { adjustStackAcresInventory, eatStackAcresFood as eatStackAcresFoodRow, landStackAcresFishAtOnce, readStackAcresEnergy } from "../stackacres-store";
import { type Bite, FISHING_BAIT_ITEM, FISHING_DEPTHS, FISHING_WATERS, type FishingDepth, type FishingWater, isFishingNight } from "@/lib/stackacres/fishing";
import { readStackAcresSkillXp } from "../stackacres-skill-store";
import { catchNews } from "@/lib/stackacres/fish-log";
import { SKILL_XP } from "@/lib/stackacres/skills";
import { recordStackAcresCatch } from "../stackacres-fish-log-store";
import { MACHINE_ITEM_CATALOGUE } from "@/lib/stackacres/machine-items";
import { savedAtOnce } from "./payments";
import {
  adoptCommittedRevision,
  fishLogOrEmpty,
  fitnessDrain,
  grantSkillXp,
  markActionFinished,
  moveStackAcresEnergy,
  recordFarmEvents,
  refusal,
  StackAcresRequestError,
  type StackAcresView,
  view,
  lost,
} from "./core";
import type { StackAcresActionResult } from "./runner";

/** What a cast was paid for with, kept under its key so the landing uses these and not what the browser says then. */
const paidCastSchema = z.object({
  hookedAt: z.number(),
  water: z.enum(FISHING_WATERS),
  depth: z.enum(FISHING_DEPTHS).optional(),
  night: z.boolean(),
  bait: z.boolean(),
  cast: z.number().min(0).max(1),
});
type PaidCast = z.infer<typeof paidCastSchema>;

const biteKey = (castId: string) => `bite:${castId}`;
const landKey = (castId: string) => `land:${castId}`;
const NO_BAIT = "You have no radishes for bait.";
const LINE_BUSY = "The line is still settling. Try again.";

/** Day or night by the farm's own clock, never the browser's word for it. */
async function fishingNight(profileId: string, now: Date): Promise<boolean> {
  return isFishingNight(gameHourAt(now.getTime(), await readStackAcresClockOffset(profileId)));
}

/**
 * Pays the energy for one cast, once, whichever of the bite and the landing reaches the server first, and answers
 * the conditions that cast is held to. The energy is spent when the fish is shown: looking at what is on the line
 * and letting it go costs the same as landing it, so asking again and again for a rare one buys nothing.
 */
async function payForCast(
  profileId: string,
  castId: string,
  asked: Omit<PaidCast, "hookedAt" | "night">,
  now: Date,
): Promise<{ cast: PaidCast; refund: (() => Promise<void>) | null }> {
  const claim = await claimStackAcresIntent(profileId, biteKey(castId), "fish-bite", now.getTime());
  if (claim.kind === "in-flight") throw new StackAcresRequestError(LINE_BUSY, 409);
  if (claim.kind === "replay") {
    const kept = paidCastSchema.safeParse(claim.result);
    if (kept.success) return { cast: kept.data, refund: null };
    throw new StackAcresRequestError("That cast is over. Cast again.", 409);
  }
  let energy = 0;
  try {
    energy = await fitnessDrain(profileId, FISHING_CAST_ENERGY);
    if (!(await moveStackAcresEnergy(profileId, -energy, now))) {
      energy = 0;
      throw await refusal(profileId, now, TOO_TIRED_TO_FISH);
    }
    const cast: PaidCast = { ...asked, night: await fishingNight(profileId, now), hookedAt: now.getTime() };
    await completeStackAcresIntent(profileId, biteKey(castId), cast);
    const spent = energy;
    return {
      cast,
      refund: async () => {
        await moveStackAcresEnergy(profileId, spent, now).catch(lost("cast energy"));
        await releaseStackAcresIntent(profileId, biteKey(castId));
      },
    };
  } catch (error) {
    if (energy > 0) await moveStackAcresEnergy(profileId, energy, now).catch(lost("cast energy"));
    await releaseStackAcresIntent(profileId, biteKey(castId));
    throw error;
  }
}

/**
 * The float is down: pays for the cast and says what is on the line, so the fight can draw the real fish. Asked
 * again with the same cast id, it answers the same fish and spends nothing more.
 */
export async function biteStackAcresFish(
  token: string,
  input: { castId: string; water: FishingWater; depth?: FishingDepth; bait: boolean; cast: number },
  now = new Date(),
): Promise<{ bite: Bite; hookedAt: number }> {
  const profile = await ensureProfile(token);
  const { castId, ...asked } = input;
  const { cast } = await payForCast(profile.id, castId, asked, now);
  const skills = await readStackAcresSkillXp(profile.id);
  return { bite: biteFor(profile.id, skills.fishing, cast, cast.hookedAt), hookedAt: cast.hookedAt };
}

type Catch = Bite & { news: "new" | "record" | null };

/**
 * The bait, the fish and the XP. Keyed by the cast, so one cast lands one fish even when its answer was lost and the
 * landing is sent again; the catch that landed is the one answered.
 */
async function bagFish(profileId: string, caught: Catch, bait: boolean, castId: string | undefined, now: Date): Promise<Catch> {
  const tried = await savedAtOnce(
    "fish_land",
    { profileId, species: caught.species },
    (key) => landStackAcresFishAtOnce(profileId, caught, bait ? FISHING_BAIT_ITEM : null, SKILL_XP.fish, key),
    castId && `fish:${castId}`,
  );
  if (!tried) throw new StackAcresRequestError("Couldn't confirm that catch. Try again.", 503);
  if (tried.saved === "no-bait") throw await refusal(profileId, now, NO_BAIT);
  if (tried.saved) {
    adoptCommittedRevision(tried.saved.revision);
    return tried.saved.caught;
  }

  if (bait && (await adjustStackAcresInventory(profileId, FISHING_BAIT_ITEM, -1)) === null) throw await refusal(profileId, now, NO_BAIT);
  try {
    await adjustStackAcresInventory(profileId, caught.species, 1);
  } catch (error) {
    if (bait) await adjustStackAcresInventory(profileId, FISHING_BAIT_ITEM, 1).catch(lost("bait"));
    throw error;
  }
  await grantSkillXp(profileId, "fishing", SKILL_XP.fish);
  return caught;
}

/**
 * The fish is worked out again here (./stackacres-fishing.ts), never taken from the client. A cast with an id is
 * held to what it was paid for at the bite: its water, depth, bait, power and the minute it bit. One without an id
 * (a page opened before casts had them, or a bite that never reached the server) pays here and bites now.
 * `cast` (0 to 1) is the player's own reported power and only moves the odds.
 */
export async function catchStackAcresFish(
  token: string,
  report: Omit<CastReport, "night"> & { castId?: string },
  now = new Date(),
): Promise<StackAcresActionResult> {
  const profile = await ensureProfile(token);
  const { castId, ...asked } = report;
  if (castId) {
    const landing = await claimStackAcresIntent(profile.id, landKey(castId), "fish-land", now.getTime());
    if (landing.kind !== "fresh") throw await refusal(profile.id, now, "That fish is already in the bag.");
  }
  let refundEnergy: (() => Promise<void>) | null = null;
  /** The fish is in the bag: nothing goes back, and this cast lands no more. */
  let landed = false;
  try {
    let cast: PaidCast;
    if (castId) {
      ({ cast, refund: refundEnergy } = await payForCast(profile.id, castId, asked, now));
    } else {
      const energy = await fitnessDrain(profile.id, FISHING_CAST_ENERGY);
      if (!(await moveStackAcresEnergy(profile.id, -energy, now))) throw await refusal(profile.id, now, TOO_TIRED_TO_FISH);
      refundEnergy = async () => {
        await moveStackAcresEnergy(profile.id, energy, now).catch(lost("cast energy"));
      };
      cast = { ...asked, night: await fishingNight(profile.id, now), hookedAt: now.getTime() };
    }
    const [skills, log] = await Promise.all([readStackAcresSkillXp(profile.id), fishLogOrEmpty(profile.id)]);
    const bite = biteFor(profile.id, skills.fishing, cast, cast.hookedAt);
    const { news, ...caught } = await bagFish(profile.id, { ...bite, news: catchNews(log, bite.species, bite.length) }, cast.bait, castId, now);
    landed = true;
    markActionFinished();
    const { species } = caught;
    // Left unfinished, the claim still says no to a second landing.
    if (castId) await completeStackAcresIntent(profile.id, landKey(castId), null).catch((error) => console.error("stackacres.landing_unmarked", { profileId: profile.id, error }));
    await Promise.all([
      recordFarmEvents(profile.id, [{ kind: "fish-caught", species }], now),
      // The fish is in the bag either way. A hiccup here only costs a line in the log.
      recordStackAcresCatch(profile.id, species, caught.length).catch((error) => console.error("stackacres.fish_log_failed", { profileId: profile.id, species, error })),
    ]);
    return { ...(await view(profile, now)), fishCaught: { ...caught, news } };
  } catch (error) {
    if (landed) throw error;
    // Energy paid in this call goes back; energy paid at the bite was for seeing the fish, and stays spent.
    if (refundEnergy) await refundEnergy();
    if (castId) await releaseStackAcresIntent(profile.id, landKey(castId));
    throw error;
  }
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

export async function lunchAction(token: string, action: LunchAction, now = new Date()): Promise<StackAcresView> {
  const profile = await ensureProfile(token);
  const pack = action.action === "pack" || (action.action === "grill" && action.pack);
  const { meal } = lunchRecipe(action);
  if (action.action === "grill" && action.fireId !== undefined) {
    const buildings = await listEmpireBuildings(profile.id);
    if (!buildings.some(b => b.id === action.fireId && b.area === "homestead" && isPlaced(b) && isCookingFire(b.kind))) {
      throw await refusal(profile.id, now, "Set up a campfire on your Homestead first.");
    }
  } else if (action.action === "grill") {
    const { layout } = await readStackAcresHouse(profile.id);
    if (!layout.some(piece => piece.kind === "stove" && isPlacedInHouse(piece))) {
      throw await refusal(profile.id, now, "Set out your house stove or use a campfire.");
    }
  }
  for (let attempt = 0; attempt < 3; attempt++) {
    const stored = pack ? null : await readStackAcresEnergy(profile.id);
    if (!pack && energyAt(stored, now) >= ENERGY_MAX) {
      throw await refusal(profile.id, now, "You're full of energy already.");
    }
    const next = pack ? null : applyEnergyDelta(stored, LUNCH_ENERGY[meal], now);
    if (!pack && !next) break;
    const result = await changeLunch(profile.id, action, stored?.version ?? 0, next);
    if (result === "ok") return view(profile, now);
    if (result === "no-bag") throw await refusal(profile.id, now, "Get a Lunch Bag at the General Store first.");
    if (result === "full") throw await refusal(profile.id, now, "Your Lunch Bag is full.");
    if (result === "missing") throw await refusal(profile.id, now, "You don't have that food.");
  }
  throw await refusal(profile.id, now, "Your energy changed. Try again.");
}
