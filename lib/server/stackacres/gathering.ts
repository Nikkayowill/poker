import "server-only";

/**
 * Clearing land, chopping trees, mining stone, picking forage and clearing a bed.
 */

import {
  type ClearingGround,
  isClearableSector,
  LAND_OBSTACLES,
  LAND_SWING_ENERGY,
  landClearingProgress,
  landObstacle,
  type LandObstacleState,
  landSwingDamage,
  swingAtLandObstacle,
  TOO_TIRED_TO_CLEAR,
} from "@/lib/stackacres/land-clearing";
import {
  clearStackAcresMuck,
  commitStackAcresWoodSwingSpendingEnergy,
  getOrCreateStackAcresForageNode,
  getOrCreateStackAcresLandObstacle,
  getOrCreateStackAcresWoodNode,
  getStackAcresUnit,
  listStackAcresLandObstacleStates,
  pickStackAcresForageAtOnce,
  readStackAcresAxeLevel,
  readStackAcresEnergy,
  recordStackAcresSectorCleared,
  swingStackAcresLandAtOnce,
  type StoredForageNode,
  type StoredStackAcresEnergy,
  type StoredWoodNode,
  writeStackAcresForagePick,
  writeStackAcresLandObstacle,
} from "../stackacres-store";
import { ensureProfile } from "../profile-store";
import { landTreeThickness } from "@/lib/stackacres/land-tree-thickness";
import { isSectorUnlocked, sectorLabel, STACKACRES_SECTORS } from "@/lib/stackacres/sectors";
import { isWoodNodeId, treeThickness, type WoodNodeId } from "@/lib/stackacres/tree-nodes";
import { AXE_SWING_ENERGY, type AxeLevel, skilledAxeDamage, TOO_TIRED_TO_CHOP } from "@/lib/stackacres/axe";
import { levelForXp, type SkillXp } from "@/lib/stackacres/skills";
import { readStackAcresSkillXp } from "../stackacres-skill-store";
import { applyEnergyDelta, energyAt, type StackAcresEnergyAnchor } from "@/lib/stackacres/energy";
import { drainedEnergy } from "@/lib/stackacres/fitness";
import { swingAtWoodNode, WOOD_HITS_TO_FELL } from "@/lib/stackacres/wood";
import { isStoneNodeId, swingAtStoneNode } from "@/lib/stackacres/stone-nodes";
import { forageEnergyGain, type ForageNodeId, type ForageNodeState, isForageNodeId, pickForageNode } from "@/lib/stackacres/forage";
import {
  adoptCommittedRevision,
  ENERGY_BUSY,
  ENERGY_WRITE_ATTEMPTS,
  energyRetryPause,
  fitnessDrain,
  grantSkillXp,
  moveStackAcresEnergy,
  parseUnitId,
  readLand,
  recordFarmEvents,
  refusal,
  StackAcresRequestError,
  type StackAcresView,
  swingXp,
  view,
  viewAfresh,
  lost,
} from "./core";
import { creditGoods, payForChange, savedAtOnce, undoUnlessSaved } from "./payments";
import type { StackAcresActionResult } from "./runner";

/** An obstacle with no row has never been touched, so it is standing. */
export function clearedObstacleIds(states: Readonly<Record<string, LandObstacleState>>): Set<string> {
  return new Set(Object.entries(states).filter(([, state]) => state.clearedAt !== null).map(([id]) => id));
}

type LandSwing = NonNullable<ReturnType<typeof swingAtLandObstacle>>;

/** The whole swing in one save. "apart" when this database can't, and then nothing was written. */
async function landSwingAtOnce(
  profileId: string,
  current: Awaited<ReturnType<typeof getOrCreateStackAcresLandObstacle>>,
  swing: LandSwing,
  energy: number,
  now: Date,
): Promise<"landed" | "stale" | "apart"> {
  for (let attempt = 0; attempt < ENERGY_WRITE_ATTEMPTS; attempt += 1) {
    if (attempt > 0) await energyRetryPause(attempt);
    const stored = await readStackAcresEnergy(profileId);
    const next = applyEnergyDelta(stored, -energy, now);
    if (!next) throw await refusal(profileId, now, TOO_TIRED_TO_CLEAR, 400);
    const tried = await savedAtOnce("land_swing", { profileId, obstacleId: current.obstacleId }, (key) =>
      swingStackAcresLandAtOnce(current, swing.nextState, swing, { expectedVersion: stored?.version ?? 0, next }, swingXp(swing.cleared), key),
    );
    if (!tried) throw new StackAcresRequestError("Couldn't confirm that swing. Try again.", 503);
    if (!tried.saved) return "apart";
    if (tried.saved.kind === "energy-stale") continue;
    if (tried.saved.kind === "stale") return "stale";
    adoptCommittedRevision(tried.saved.revision);
    return "landed";
  }
  throw await refusal(profileId, now, ENERGY_BUSY);
}

/** Clearing land counts as chopping and mining for the farm board and the travellers. */
async function recordSwingGoods(profileId: string, swing: LandSwing, now: Date): Promise<void> {
  if (swing.item === "wood") await recordFarmEvents(profileId, [{ kind: "wood-chopped", count: swing.quantity }], now);
  if (swing.item === "stone") await recordFarmEvents(profileId, [{ kind: "stone-mined", count: swing.quantity }], now);
}

/** Saves one swing at a rock, tree or scrub and answers with the goods it paid. Null when another tap got there first. */
async function landSwing(
  profileId: string,
  current: Awaited<ReturnType<typeof getOrCreateStackAcresLandObstacle>>,
  swing: LandSwing,
  energy: number,
  now: Date,
): Promise<number | null> {
  const together = await landSwingAtOnce(profileId, current, swing, energy, now);
  if (together === "stale") return null;
  if (together === "landed") {
    if (!swing.item || swing.quantity <= 0) return 0;
    await recordSwingGoods(profileId, swing, now);
    return swing.quantity;
  }

  if (!(await moveStackAcresEnergy(profileId, -energy, now))) throw await refusal(profileId, now, TOO_TIRED_TO_CLEAR, 400);

  const rest = () => moveStackAcresEnergy(profileId, energy, now).catch(lost("swing energy"));
  try {
    if (!(await writeStackAcresLandObstacle(current, swing.nextState))) {
      await rest();
      return null;
    }
  } catch (error) {
    const swung = async () => {
      const after = await getOrCreateStackAcresLandObstacle(profileId, current.obstacleId);
      return after.version === current.version + 1 && after.hitsRemaining === swing.nextState.hitsRemaining;
    };
    await undoUnlessSaved(error, swung, rest);
  }

  const given =
    swing.item && swing.quantity > 0 && (await creditGoods(profileId, [{ item: swing.item, quantity: swing.quantity }])) !== null;
  if (given) await recordSwingGoods(profileId, swing, now);
  await grantSkillXp(profileId, "forestry", swingXp(swing.cleared));
  return given ? swing.quantity : 0;
}

/** One swing. The sector opens by itself when its last obstacle comes down. */
export async function workStackAcresLand(
  token: string,
  obstacleIdInput: string,
  now = new Date(),
): Promise<StackAcresActionResult> {
  const obstacle = landObstacle(obstacleIdInput);
  if (!obstacle) throw new StackAcresRequestError("There is nothing there.", 400);
  const profile = await ensureProfile(token);
  await assertLandReachable(profile.id, obstacle.ground, now);

  const [landEnergy, current, axe] = await Promise.all([
    fitnessDrain(profile.id, LAND_SWING_ENERGY),
    getOrCreateStackAcresLandObstacle(profile.id, obstacle.id),
    readStackAcresAxeLevel(profile.id),
  ]);
  const swing = swingAtLandObstacle(obstacle.kind, current, now, landSwingDamage(obstacle.kind, axe), landTreeThickness(obstacle));
  const paid = swing && (await landSwing(profile.id, current, swing, landEnergy, now));
  if (!swing || paid === null) return { ...(await view(profile, now)), landCleared: null };
  const opened = swing.cleared && (await openIfCleared(profile.id, obstacle.ground, now));
  return {
    ...(await view(profile, now)),
    landCleared: {
      obstacleId: obstacle.id,
      ground: obstacle.ground,
      item: paid > 0 ? swing.item : null,
      quantity: paid,
      cleared: swing.cleared,
      sectorOpened: opened,
    },
  };
}

async function assertLandReachable(profileId: string, ground: ClearingGround, now: Date): Promise<void> {
  if (ground === "cropfields" || ground === "empire") return;
  const requires = STACKACRES_SECTORS[ground].requires;
  if (!requires) return;
  const { sectors } = await readLand(profileId);
  if (isSectorUnlocked(requires, sectors)) return;
  throw await refusal(profileId, now, `${sectorLabel(requires)} comes first.`);
}

async function openIfCleared(profileId: string, ground: ClearingGround, now: Date): Promise<boolean> {
  if (!isClearableSector(ground)) return false;
  const sector = ground;
  const states = await listStackAcresLandObstacleStates(profileId);
  const progress = landClearingProgress(
    sector,
    LAND_OBSTACLES[sector].map((obstacle) => ({
      id: obstacle.id,
      cleared: states[obstacle.id]?.clearedAt != null,
    })),
  );
  if (!progress.done) return false;
  const recorded = await recordStackAcresSectorCleared(profileId, sector, now);
  return recorded;
}

export async function chopStackAcresWoodTree(
  token: string,
  nodeIdInput: string,
  now = new Date(),
): Promise<StackAcresActionResult> {
  if (!isWoodNodeId(nodeIdInput)) throw new StackAcresRequestError("Not a real tree.", 400);
  const nodeId: WoodNodeId = nodeIdInput;
  const profile = await ensureProfile(token);

  // Energy, tree, Wood, XP and revision commit in one transaction (`chop_stackacres_wood_node_spend`), so a swing
  // that does not land changes nothing. A stale energy row is re-read and tried again.
  for (let attempt = 0; attempt < ENERGY_WRITE_ATTEMPTS; attempt += 1) {
    if (attempt > 0) await energyRetryPause(attempt);
    const [stored, current, axe, skills]: [StoredStackAcresEnergy | null, StoredWoodNode, AxeLevel, SkillXp] = await Promise.all([
      readStackAcresEnergy(profile.id),
      getOrCreateStackAcresWoodNode(profile.id, nodeId),
      readStackAcresAxeLevel(profile.id),
      readStackAcresSkillXp(profile.id),
    ]);
    const nextEnergy = applyEnergyDelta(stored, -drainedEnergy(AXE_SWING_ENERGY, levelForXp(skills.fitness)), now);
    if (!nextEnergy) throw await refusal(profile.id, now, TOO_TIRED_TO_CHOP, 400);

    const swing = swingAtWoodNode(current, now, skilledAxeDamage(WOOD_HITS_TO_FELL, axe, levelForXp(skills.forestry)), treeThickness(nodeId));
    if (!swing) return { ...(await view(profile, now)), woodChopped: null };

    const committed = await commitStackAcresWoodSwingSpendingEnergy(
      current,
      swing.nextState,
      swing.woodGained,
      { expectedVersion: stored?.version ?? 0, next: nextEnergy },
      swingXp(swing.felled),
    );
    if (committed.kind === "energy-stale") continue;
    if (committed.kind === "node-stale") return { ...(await view(profile, now)), woodChopped: null };
    adoptCommittedRevision(committed.revision);

    await recordFarmEvents(profile.id, [{ kind: "wood-chopped", count: swing.woodGained }], now);
    return {
      ...(await view(profile, now)),
      woodChopped: { nodeId, quantity: swing.woodGained, felled: swing.felled },
    };
  }
  throw await refusal(profile.id, now, ENERGY_BUSY);
}

/** One swing at a yard boulder, which grows back. */
export async function mineStackAcresStoneNode(
  token: string,
  nodeIdInput: string,
  now = new Date(),
): Promise<StackAcresActionResult> {
  if (!isStoneNodeId(nodeIdInput)) throw new StackAcresRequestError("There is nothing to mine there.", 400);
  const profile = await ensureProfile(token);
  const [energy, current] = await Promise.all([
    fitnessDrain(profile.id, LAND_SWING_ENERGY),
    getOrCreateStackAcresLandObstacle(profile.id, nodeIdInput),
  ]);
  const swing = swingAtStoneNode(current, now);
  const paid = swing && (await landSwing(profile.id, current, swing, energy, now));
  return {
    ...(await view(profile, now)),
    stoneMined: { landed: paid !== null, broke: paid !== null && swing!.cleared, amount: paid ?? 0 },
  };
}

/** The bush and its energy in one save. "apart" when this database can't, and then nothing was written. */
async function pickAtOnce(current: StoredForageNode, next: ForageNodeState, now: Date): Promise<number | "stale" | "apart"> {
  const { profileId, nodeId } = current;
  for (let attempt = 0; attempt < ENERGY_WRITE_ATTEMPTS; attempt += 1) {
    if (attempt > 0) await energyRetryPause(attempt);
    const stored = await readStackAcresEnergy(profileId);
    const gain = forageEnergyGain(energyAt(stored, now));
    const energy = gain > 0 ? applyEnergyDelta(stored, gain, now) : null;
    if (!energy) return "stale";
    const tried = await savedAtOnce("forage_pick", { profileId, nodeId }, (key) =>
      pickStackAcresForageAtOnce(current, next, { expectedVersion: stored?.version ?? 0, next: energy }, key),
    );
    if (!tried) throw new StackAcresRequestError("Couldn't confirm that pick. Try again.", 503);
    if (!tried.saved) return "apart";
    if (tried.saved.kind === "energy-stale") continue;
    if (tried.saved.kind === "stale") return "stale";
    adoptCommittedRevision(tried.saved.revision);
    return gain;
  }
  throw await refusal(profileId, now, ENERGY_BUSY);
}

/** Retry-safe: the pick is version-guarded, so a duplicate finds nothing to update and gives no energy. */
export async function gatherStackAcresForage(
  token: string,
  nodeIdInput: string,
  now = new Date(),
): Promise<StackAcresActionResult> {
  if (!isForageNodeId(nodeIdInput)) {
    throw new StackAcresRequestError("There is nothing to pick there.", 400);
  }
  const nodeId: ForageNodeId = nodeIdInput;
  const profile = await ensureProfile(token);

  const gain = forageEnergyGain(energyAt(await readStackAcresEnergy(profile.id), now));
  if (gain <= 0) return { ...(await view(profile, now)), foraged: null };

  const current: StoredForageNode = await getOrCreateStackAcresForageNode(profile.id, nodeId);
  const picked = pickForageNode(current, now);
  if (!picked) {
    return { ...(await view(profile, now)), foraged: null };
  }

  const together = await pickAtOnce(current, picked.nextState, now);
  if (together === "stale") return { ...(await view(profile, now)), foraged: null };
  if (together !== "apart") {
    await recordFarmEvents(profile.id, [{ kind: "forage-picked", count: picked.berries }], now);
    return { ...(await view(profile, now)), foraged: { nodeId, berries: picked.berries, energy: together } };
  }

  const written = await writeStackAcresForagePick(current, picked.nextState);
  if (!written) {
    return { ...(await view(profile, now)), foraged: null };
  }

  let moved: StackAcresEnergyAnchor | null = null;
  try {
    moved = await moveStackAcresEnergy(profile.id, gain, now);
  } catch (error) {
    await writeStackAcresForagePick(written, current).catch(lost("forage pick"));
    throw error;
  }
  if (!moved) {
    // Guarded on the row this call just wrote, so a pick that landed in between is left alone.
    await writeStackAcresForagePick(written, current).catch(lost("forage pick"));
    return { ...(await view(profile, now)), foraged: null };
  }

  await recordFarmEvents(profile.id, [{ kind: "forage-picked", count: picked.berries }], now);
  return {
    ...(await view(profile, now)),
    foraged: { nodeId, berries: picked.berries, energy: gain },
  };
}

export async function clearStackAcresUnit(
  token: string,
  unitIdInput: string,
  now = new Date(),
): Promise<StackAcresView> {
  const unitId = parseUnitId(unitIdInput);
  const profile = await ensureProfile(token);

  const unit = await getStackAcresUnit(profile.id, unitId);
  if (!unit || unit.status !== "mucked" || unit.muckFee === null) {
    throw await refusal(profile.id, now, "Nothing to clear here.", 404);
  }

  const fee = unit.muckFee;
  await payForChange(profile.id, now, {
    gold: fee,
    reason: "stackacres_clear_muck",
    short: `Clearing this costs ${fee.toLocaleString()} Gold.`,
    change: async () => {
      if (!(await clearStackAcresMuck(unit))) throw new StackAcresRequestError("That moved on.", 409);
    },
    landed: async () => (await getStackAcresUnit(profile.id, unit.id)) === null,
  });

  return viewAfresh(token, now);
}
