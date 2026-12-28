import "server-only";

/**
 * Townspeople and the city: gifts, the gym, the travelers' story, rent, buying a home and town repairs.
 */

import { isQuestPlaceId } from "@/lib/stackacres/story/places";
import { ensureProfile } from "../profile-store";
import { FRIENDSHIP_LADDER, FRIENDSHIP_NPCS, giftPoints, isNpcId, type NpcId, rungThresholdsFor } from "@/lib/stackacres/friendship";
import { isMachineItem, type MachineItemId, machineItemLabel } from "@/lib/stackacres/machine-items";
import { stackacresExchangeDay } from "@/lib/stackacres/exchange";
import {
  giveStackAcresGift as giveStackAcresGift_store,
  listStackAcresFilledSupply,
  readStackAcresFriendship,
  readStackAcresInventory,
  readStackAcresSectors,
  readStackAcresStory,
  readStackAcresToolTier,
  turnInStackAcresStory,
  writeStackAcresStory,
} from "../stackacres-store";
import { GYM_STATIONS, isGymStationId, TOO_TIRED_TO_WORK_OUT, workOutBlock, workOutBlockMessage } from "@/lib/stackacres/fitness";
import { advanceStackAcresRevival, readStackAcresRevival } from "../stackacres-revival-store";
import { addStackAcresSkillXp, readStackAcresSkillXp } from "../stackacres-skill-store";
import { levelForXp } from "@/lib/stackacres/skills";
import { isTravelerId, TRAVELER_CATALOGUE, type TravelerId } from "@/lib/stackacres/story/travelers";
import { activeQuest, applyTurnIn, meetTraveler } from "@/lib/stackacres/story/state";
import { isStoryItemId } from "@/lib/stackacres/story/items";
import { listStackAcresSoilTiles } from "../stackacres-soil-store";
import { questFlatObjectives } from "@/lib/stackacres/story/quests";
import type { StackAcresCrop } from "@/lib/stackacres/catalogue";
import { adjustStackAcresSeedStock } from "../stackacres-seed-store";
import { purchaseCityHome, settleCityRent } from "../stackacres-housing-store";
import { HOME_BLOCKS, isCityHome } from "@/lib/stackacres/housing";
import { communitySupplyFrom, INSTITUTION_LABELS, type InstitutionId, isInstitutionId } from "@/lib/stackacres/institutions";
import { nextStage, repairBlock, repairBlockMessage } from "@/lib/stackacres/revival";
import { inventoryQuantity } from "@/lib/stackacres/inventory";
import {
  moveStackAcresEnergy,
  readShopProgress,
  recordStoryEvents,
  refusal,
  StackAcresRequestError,
  type StackAcresView,
  STORY_WRITE_ATTEMPTS,
  view,
  viewAfresh,
} from "./core";
import { payForChange, spendStackAcresMaterials } from "./payments";
import type { StackAcresActionResult } from "./runner";

export async function reachStackAcresQuestPlace(
  token: string,
  placeIdInput: string,
  now = new Date(),
): Promise<StackAcresView> {
  if (!isQuestPlaceId(placeIdInput)) {
    throw new StackAcresRequestError("There is nothing to do there.", 400);
  }
  const placeId = placeIdInput;
  const profile = await ensureProfile(token);
  await recordStoryEvents(profile.id, [{ kind: "place-reached", placeId }], now);
  return view(profile, now);
}

/** `give_homestead_gift` checks the day gate before touching inventory, so a refused gift costs nothing. */
export async function giveStackAcresGift(
  token: string,
  npcInput: string,
  itemInput: string,
  now = new Date(),
): Promise<StackAcresActionResult> {
  if (!isNpcId(npcInput)) throw new StackAcresRequestError("There is nobody there to give that to.", 400);
  if (!isMachineItem(itemInput)) throw new StackAcresRequestError("That is not something you can give.", 400);
  const npc: NpcId = npcInput;
  const item: MachineItemId = itemInput;
  const profile = await ensureProfile(token);
  const today = stackacresExchangeDay(now);

  const result = await giveStackAcresGift_store(profile.id, npc, item, giftPoints(npc, item), today, rungThresholdsFor(npc));
  const grantedKeepsake = result.grantedRung === null ? null : FRIENDSHIP_LADDER[npc][result.grantedRung].keepsake;
  return {
    ...(await view(profile, now)),
    gift: { npc, points: result.points, outcome: result.outcome, grantedKeepsake },
  };
}

export async function workOutAtGym(token: string, stationInput: string, now = new Date()): Promise<StackAcresActionResult> {
  if (!isGymStationId(stationInput)) throw new StackAcresRequestError("That isn't gym equipment.", 400);
  const station = stationInput;
  const def = GYM_STATIONS[station];
  const profile = await ensureProfile(token);
  const [stages, skills] = await Promise.all([readStackAcresRevival(profile.id), readStackAcresSkillXp(profile.id)]);
  const before = levelForXp(skills.fitness);
  const block = workOutBlock({ station, gymStage: stages.gym, level: before, energy: Number.POSITIVE_INFINITY });
  if (block) throw await refusal(profile.id, now, workOutBlockMessage(station, block));

  const spent = await moveStackAcresEnergy(profile.id, -def.energy, now);
  if (!spent) throw await refusal(profile.id, now, TOO_TIRED_TO_WORK_OUT);

  // Not `grantSkillXp`, which swallows a failed write: here the XP is the whole payout, so a failure gives the
  // energy back.
  let total: number;
  try {
    total = await addStackAcresSkillXp(profile.id, "fitness", def.xp);
  } catch (error) {
    await moveStackAcresEnergy(profile.id, def.energy, now).catch(() => null);
    console.error("stackacres.fitness_xp_failed", { profileId: profile.id, error });
    throw await refusal(profile.id, now, "The workout didn't count. Try again.", 503);
  }
  const after = levelForXp(total);
  return {
    ...(await view(profile, now)),
    workedOut: { station, xp: def.xp, level: after, leveledUp: after > before },
  };
}

export async function meetStackAcresTraveler(
  token: string,
  travelerInput: string,
  now = new Date(),
): Promise<StackAcresActionResult> {
  if (!isTravelerId(travelerInput)) throw new StackAcresRequestError("There is nobody there to talk to.", 400);
  const traveler: TravelerId = travelerInput;
  const name = TRAVELER_CATALOGUE[traveler].name;
  const profile = await ensureProfile(token);

  for (let attempt = 0; attempt < STORY_WRITE_ATTEMPTS; attempt += 1) {
    const [current, progress] = await Promise.all([readStackAcresStory(profile.id), readShopProgress(profile.id)]);
    const result = meetTraveler(current.story, traveler, progress);
    if (result.outcome === "locked") {
      throw await refusal(profile.id, now, `${name} is not ready to talk yet.`);
    }
    if (result.outcome === "already-met") {
      return { ...(await view(profile, now)), storyResult: { traveler, outcome: "already-met", granted: [] } };
    }
    if ((await writeStackAcresStory(profile.id, result.story, current.version)) !== null) {
      return { ...(await view(profile, now)), storyResult: { traveler, outcome: "met", granted: [] } };
    }
  }
  throw await refusal(profile.id, now, `${name} was mid-sentence. Try again.`);
}

/** Debits the deliver items and advances the quest in one transaction (`turn_in_homestead_story_quest`). */
export async function turnInStackAcresTravelerQuest(
  token: string,
  travelerInput: string,
  rewardInput: string | undefined,
  now = new Date(),
): Promise<StackAcresActionResult> {
  if (!isTravelerId(travelerInput)) throw new StackAcresRequestError("There is nobody there to talk to.", 400);
  const traveler: TravelerId = travelerInput;
  const name = TRAVELER_CATALOGUE[traveler].name;
  const chosenReward = rewardInput !== undefined && isStoryItemId(rewardInput) ? rewardInput : null;
  const profile = await ensureProfile(token);

  for (let attempt = 0; attempt < STORY_WRITE_ATTEMPTS; attempt += 1) {
    const [current, inventory, tool, cleared, soilTiles, friendshipRows] = await Promise.all([
      readStackAcresStory(profile.id),
      readStackAcresInventory(profile.id),
      readStackAcresToolTier(profile.id),
      readStackAcresSectors(profile.id),
      listStackAcresSoilTiles(profile.id),
      Promise.all(FRIENDSHIP_NPCS.map((npc) => readStackAcresFriendship(profile.id, npc))),
    ]);
    const friendshipPoints = {} as Record<NpcId, number>;
    FRIENDSHIP_NPCS.forEach((npc, index) => {
      friendshipPoints[npc] = friendshipRows[index].points;
    });
    const result = applyTurnIn(
      current.story,
      traveler,
      inventory,
      {
        tool,
        sectorsCleared: cleared.length,
        soilBeds: soilTiles.length,
      },
      chosenReward,
      friendshipPoints,
    );
    if (result.outcome === "not-met") {
      throw await refusal(profile.id, now, `Say hello to ${name} first.`);
    }
    if (result.outcome === "already-done") {
      throw await refusal(profile.id, now, `${name} has already gone home.`);
    }
    if (result.outcome === "quest-locked") {
      const quest = activeQuest(current.story.travelers[traveler], traveler);
      if (quest === null) throw new Error(`${traveler}: quest-locked with no active quest`);
      throw await refusal(profile.id, now, `${quest.title} isn't open to hand in yet.`);
    }
    if (result.outcome === "not-ready") {
      const quest = activeQuest(current.story.travelers[traveler], traveler);
      if (quest === null) throw new Error(`${traveler}: not-ready with no active quest`);
      throw await refusal(profile.id, now, `${quest.title} is not finished yet.`);
    }
    if (result.outcome === "reward-required") {
      throw await refusal(profile.id, now, "Choose one to take.");
    }
    const quest = result.quest;
    if (quest === null) throw new Error(`${traveler}: turn-in ${result.outcome} without a quest`);

    const debits = questFlatObjectives(quest).flatMap((objective) =>
      objective.kind === "deliver" ? [{ item: objective.item, quantity: objective.target }] : [],
    );
    const written = await turnInStackAcresStory(profile.id, result.story, current.version, debits);
    if (written === "insufficient") {
      throw await refusal(profile.id, now, `You do not have everything ${name} asked for.`);
    }
    if (written === "ok") {
      // After the version-guarded write, so it lands once per turn-in. Seed is not
      // money: a failed grant is logged rather than unwinding a quest already handed in.
      let seeds: { crop: StackAcresCrop; quantity: number } | undefined;
      if (quest.seeds) {
        const given = await adjustStackAcresSeedStock(profile.id, quest.seeds.crop, quest.seeds.quantity).catch((error: unknown) => {
          console.error("stackacres.quest_seeds_failed", { profileId: profile.id, quest: quest.id, error });
          return null;
        });
        if (given !== null) seeds = { ...quest.seeds };
      }
      return {
        ...(await view(profile, now)),
        storyResult: { traveler, outcome: result.outcome, granted: result.granted, ...(seeds ? { seeds } : {}) },
      };
    }
  }
  throw await refusal(profile.id, now, `${name} was mid-sentence. Try again.`);
}

export async function settleStackAcresRent(token: string, now = new Date()): Promise<StackAcresView & { rentPaid: number }> {
  const profile = await ensureProfile(token);
  const rentPaid = await settleCityRent(profile.id, now);
  return { ...(await viewAfresh(token, now)), rentPaid };
}

export async function buyStackAcresHome(token: string, home: string, now = new Date()): Promise<StackAcresView> {
  if (!isCityHome(home)) throw new StackAcresRequestError("Unknown city home.", 400);
  const profile = await ensureProfile(token);
  const result = await purchaseCityHome(profile.id, home, now);
  if (result !== "bought") throw new StackAcresRequestError(HOME_BLOCKS[result], 409);
  return viewAfresh(token, now);
}

/** Materials leave first, then Gold, then the stage moves, guarded on the stage it was at. */
export async function repairStackAcresInstitution(token: string, institutionInput: string, now = new Date()): Promise<StackAcresView> {
  if (!isInstitutionId(institutionInput)) throw new StackAcresRequestError("There is nothing like that to repair.", 400);
  const institution = institutionInput;
  const label = INSTITUTION_LABELS[institution];
  const profile = await ensureProfile(token);
  const [stages, filled, inventory] = await Promise.all([
    readStackAcresRevival(profile.id),
    listStackAcresFilledSupply(profile.id),
    readStackAcresInventory(profile.id),
  ]);
  const next = nextStage(stages, institution);
  const block = repairBlock({
    institution,
    stages,
    community: communitySupplyFrom(filled),
    held: (item) => inventoryQuantity(inventory, item),
    // Gold is the debit's own answer below, so it can't race a spend elsewhere.
    gold: null,
  });
  if (block) throw await refusal(profile.id, now, repairBlockMessage(block, institution));
  if (!next) throw await refusal(profile.id, now, `The ${label} is fully restored.`);

  const { gold, materials } = next.stage.cost;
  const { refund: refundMaterials } = await spendStackAcresMaterials(
    profile.id,
    materials,
    now,
    (material) => `This repair needs ${machineItemLabel(material.item, material.quantity)}.`,
  );
  await payForChange(profile.id, now, {
    gold,
    reason: "stackacres_repair",
    short: `This repair costs ${gold.toLocaleString()} Gold.`,
    change: async () => {
      if ((await advanceStackAcresRevival(profile.id, institution, next.number - 1)) === null) {
        throw new StackAcresRequestError(`The ${label} was already repaired.`, 409);
      }
    },
    landed: () => confirmRevivalStage(profile.id, institution, next.number),
    giveBack: refundMaterials,
  });
  return viewAfresh(token, now);
}

/** Whether `institution` has reached `stage`, read up to twice, or null when neither read answered. */
async function confirmRevivalStage(profileId: string, institution: InstitutionId, stage: number): Promise<boolean | null> {
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      return (await readStackAcresRevival(profileId))[institution] >= stage;
    } catch {
      // Read again once.
    }
  }
  return null;
}
