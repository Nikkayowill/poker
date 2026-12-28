import "server-only";

/**
 * Machines and what they make: placing one, recipes, the polled `workStackAcres` settle, and the retired vat
 * and cellar.
 */

import {
  AUTO_START_MACHINES,
  isMachineDone,
  isMachineKind,
  isRetiredMachine,
  MACHINE_CAP,
  MACHINE_CATALOGUE,
  type MachineKind,
} from "@/lib/stackacres/machines";
import { ensureProfile } from "../profile-store";
import {
  adjustStackAcresInventory,
  collectStackAcresMachine,
  collectStackAcresWheatPlot,
  createStackAcresMachine,
  listStackAcresMachines,
  listStackAcresWheatPlots,
  processStackAcresRecipe,
  processStackAcresRecipeMulti,
  readStackAcresAgingManifest,
  recordStackAcresFlag,
  startStackAcresMachine,
  type StoredMachine,
} from "../stackacres-store";
import { type MachineItemId, machineItemLabel, machineItemNoun, type MachineProcessedItem } from "@/lib/stackacres/machine-items";
import { randomUUID } from "node:crypto";
import { agedGoldValue, AGING_TIERS, type AgingTier, CELLAR_AGING_TIERS, vatTierForElapsed } from "@/lib/stackacres/aging";
import { type ChapterGoal, chapterMadeKey, isChapterGoal } from "@/lib/stackacres/chapters";
import {
  isInstantRecipe,
  isRecipeId,
  maxBatchesFor,
  RECIPE_CATALOGUE,
  type RecipeId,
  recipesForMachine,
  scaledInputs,
} from "@/lib/stackacres/recipes";
import { isWheatPlotReady, WHEAT_YIELD_QUANTITY } from "@/lib/stackacres/wheat-plot";
import type { StoryEvent } from "@/lib/stackacres/story/events";
import {
  landFee,
  recordStoryEvents,
  refusal,
  StackAcresRequestError,
  type StackAcresView,
  view,
  viewAfresh,
} from "./core";
import { runFeedSilo } from "./feeding";
import {
  creditGoods,
  finishPendingPayments,
  payForChange,
  payReceipt,
  recordPayout,
  returnItems,
  spendStackAcresMaterials,
  undoUnlessSaved,
} from "./payments";
import type { StackAcresActionResult } from "./runner";

export async function placeStackAcresMachine(
  token: string,
  kindInput: string,
  now = new Date(),
): Promise<StackAcresView> {
  if (!isMachineKind(kindInput)) throw new StackAcresRequestError("Not a real machine.", 400);
  const kind: MachineKind = kindInput;
  const def = MACHINE_CATALOGUE[kind];
  const profile = await ensureProfile(token);

  // The Vat, the Cellar and the Farm Kitchen are no longer built (see
  // RETIRED_MACHINE_KINDS). Refused before anything is spent.
  if (isRetiredMachine(kind)) {
    throw await refusal(profile.id, now, `The ${def.label} isn't built any more.`);
  }

  const machines = await listStackAcresMachines(profile.id);
  // The `homestead_machines_one_per_kind` index is the real guard.
  if (machines.some((machine) => machine.kind === kind)) {
    throw await refusal(profile.id, now, `You already have a ${def.label}.`);
  }
  if (machines.length >= MACHINE_CAP) {
    throw await refusal(
      profile.id,
      now,
      `You already have ${MACHINE_CAP} machines placed. That is all the room there is for now.`,
    );
  }

  const { refund: refundMaterials } = await spendStackAcresMaterials(
    profile.id,
    def.materials ?? [],
    now,
    (material) =>
      `A ${def.label} needs ${material.quantity.toLocaleString()} ${machineItemNoun(material.item, material.quantity)}.`,
  );

  const id = randomUUID();
  await payForChange(profile.id, now, {
    gold: def.placeCost,
    reason: "stackacres_machine",
    short: `A ${def.label} costs ${def.placeCost.toLocaleString()} Gold.`,
    change: async () => {
      if (!(await createStackAcresMachine(profile.id, kind, now, id))) {
        throw new StackAcresRequestError(`You already have a ${def.label}.`, 409);
      }
    },
    landed: async () => (await listStackAcresMachines(profile.id)).some((machine) => machine.id === id),
    giveBack: refundMaterials,
  });

  return viewAfresh(token, now);
}

/** Neither the Vat nor the Cellar takes a new batch any more; one sealed before that can still be collected. */
async function requireAgingMachine(profileId: string, kind: "vat" | "cellar", now: Date) {
  const machines = await listStackAcresMachines(profileId);
  const machine = machines.find((candidate) => candidate.kind === kind);
  if (!machine) {
    throw await refusal(
      profileId,
      now,
      kind === "vat" ? "Place a Fermenting Vat first." : "Build the Preserves Cellar first.",
      404,
    );
  }
  return machine;
}

export async function collectStackAcresVat(
  token: string,
  now = new Date(),
): Promise<StackAcresActionResult> {
  return collectStackAcresAging(token, "vat", AGING_TIERS, now);
}

export async function collectStackAcresCellar(
  token: string,
  now = new Date(),
): Promise<StackAcresActionResult> {
  return collectStackAcresAging(token, "cellar", CELLAR_AGING_TIERS, now);
}

async function collectStackAcresAging(
  token: string,
  kind: "vat" | "cellar",
  tiers: readonly AgingTier[],
  now: Date,
): Promise<StackAcresActionResult> {
  const profile = await ensureProfile(token);
  await finishPendingPayments(profile.id);
  const machine = await requireAgingMachine(profile.id, kind, now);
  const place = kind === "vat" ? "the vat" : "the cellar";

  const manifest = await readStackAcresAgingManifest(profile.id, machine.id);
  if (!manifest) {
    throw await refusal(profile.id, now, `Nothing is sealed in ${place}.`, 404);
  }

  const elapsedMs = now.getTime() - Date.parse(manifest.sealedAt);
  const tier = vatTierForElapsed(elapsedMs, tiers);
  if (!tier) {
    throw await refusal(profile.id, now, `Still aging. Come back once it reaches ${tiers[0].label} quality.`);
  }
  const gold = agedGoldValue(manifest.baseGoldValue, tier);

  const receipt = await recordPayout(profile.id, now, {
    kind: `stackacres_${kind}_collect`,
    source: { type: "aging", manifest },
    gross: gold,
    fee: await landFee(profile.id),
  });
  if (!receipt) {
    throw await refusal(profile.id, now, "That batch was already collected.");
  }
  // `vatCollected.gold` below is the batch's full worth; the receipt carries what's left after the land fee.
  await payReceipt(receipt, profile.id);

  return {
    ...(await viewAfresh(token, now)),
    vatCollected: {
      quantity: manifest.quantity,
      tier: tier.tier,
      stars: tier.stars,
      multiplier: tier.multiplier,
      gold,
    },
  };
}

interface StackAcresWorkResult {
  wheatCollected: number;
  machinesStarted: number;
  machinesCollected: number;
  siloServings: number;
  goal?: ChapterGoal;
}

/** Marks a chapter food as made. Returns it the first time only. A failed write is logged and the
 *  next batch sets it, so it never fails the action that made the food. */
async function recordChapterGoal(profileId: string, item: string): Promise<ChapterGoal | undefined> {
  if (!isChapterGoal(item)) return undefined;
  try {
    return (await recordStackAcresFlag(profileId, chapterMadeKey(item))) ? item : undefined;
  } catch (error) {
    console.error("stackacres.chapter_goal_failed", { profileId, item, error });
    return undefined;
  }
}

/**
 * Takes a queued recipe's inputs and starts the machine under its version guard. "short" (not enough on hand)
 * and "lost" (another call started it) both hand back whatever left.
 */
async function startRecipeRun(
  profileId: string,
  machine: StoredMachine,
  recipeId: RecipeId,
  batches: number,
  now: Date,
): Promise<Date | "short" | "lost"> {
  const def = RECIPE_CATALOGUE[recipeId];
  const taken: { item: MachineItemId; quantity: number }[] = [];
  try {
    for (const input of def.inputs) {
      const quantity = input.quantity * batches;
      if ((await adjustStackAcresInventory(profileId, input.item, -quantity)) === null) {
        await returnItems(profileId, taken);
        return "short";
      }
      taken.push({ item: input.item, quantity });
    }
    // N batches take N times as long, the same wait as N single taps.
    const readyAt = new Date(now.getTime() + def.processingMs * batches);
    if (await startStackAcresMachine(machine, now, readyAt, recipeId, def.output.quantity * batches)) return readyAt;
  } catch (error) {
    const running = async () =>
      (await listStackAcresMachines(profileId)).some(
        ({ id, status, version, startedAt }) =>
          id === machine.id && status === "working" && version === machine.version + 1 && Date.parse(startedAt ?? "") === now.getTime(),
      );
    await undoUnlessSaved(error, running, () => returnItems(profileId, taken));
    return new Date(now.getTime() + def.processingMs * batches);
  }
  await returnItems(profileId, taken);
  return "lost";
}

/**
 * Settles everything that became possible since the last call: ripe wheat plots, finished machines, idle queued
 * machines with enough input, the Feed Silo. Polled by the client, idempotent, and moves no Gold.
 */
export async function workStackAcres(
  token: string,
  now = new Date(),
): Promise<StackAcresView & { work: StackAcresWorkResult }> {
  const profile = await ensureProfile(token);
  const siloServings = await runFeedSilo(profile.id, now);

  let wheatCollected = 0;
  const wheatPlots = await listStackAcresWheatPlots(profile.id);
  for (const plot of wheatPlots) {
    if (!isWheatPlotReady(plot, now)) continue;
    const settled = await collectStackAcresWheatPlot(plot, now);
    if (!settled) continue;
    const shelved = await creditGoods(profile.id, [
      { item: "wheat", quantity: WHEAT_YIELD_QUANTITY },
      { item: "straw", quantity: 3 },
    ]);
    if (shelved !== null) wheatCollected += 1;
  }

  let machinesStarted = 0;
  let machinesCollected = 0;
  let goal: ChapterGoal | undefined;
  const processedEvents: StoryEvent[] = [];
  const machines = await listStackAcresMachines(profile.id);
  for (const machine of machines) {
    if (machine.status === "idle") {
      // Instant recipes are the player's choice; auto-starting one would silently spend their goods.
      if (!(AUTO_START_MACHINES as readonly string[]).includes(machine.kind)) continue;
      const recipe = recipesForMachine(machine.kind).find((id) => !isInstantRecipe(id));
      if (!recipe) continue;
      const run = await startRecipeRun(profile.id, machine, recipe, 1, now);
      if (run === "short" || run === "lost") continue;
      machinesStarted += 1;
    } else if (isMachineDone(machine, now)) {
      // Pays what the row snapshotted at the start, so a retune mid-run changes nothing.
      const settled = await collectStackAcresMachine(machine, now);
      if (!settled) continue;
      if (!machine.recipeId || machine.unitsProcessing <= 0) {
        console.error("stackacres.machine_run_missing_recipe", {
          profileId: profile.id,
          machineId: machine.id,
        });
        continue;
      }
      const output = RECIPE_CATALOGUE[machine.recipeId].output.item;
      const credited = machine.unitsProcessing;
      if ((await creditGoods(profile.id, [{ item: output, quantity: credited }])) === null) continue;
      machinesCollected += 1;
      processedEvents.push({ kind: "processed", recipe: machine.recipeId, count: credited });
      goal = (await recordChapterGoal(profile.id, output)) ?? goal;
    }
  }

  await recordStoryEvents(profile.id, processedEvents, now);
  return {
    ...(await view(profile, now)),
    work: {
      wheatCollected,
      machinesStarted,
      machinesCollected,
      siloServings,
      goal,
    },
  };
}

interface ProcessRecipeResult {
  recipe: RecipeId;
  produced: { item: MachineProcessedItem; quantity: number } | null;
  readyAt: string | null;
  goal?: ChapterGoal;
}

/**
 * An instant recipe debits and credits in one transaction. A queued one debits, then starts the machine under its
 * version guard. A null from the store is a refusal with nothing written, answered 409 so the client can tell it
 * from an ambiguous failure.
 */
export async function processRecipe(
  profileId: string,
  recipeId: RecipeId,
  now = new Date(),
  batches = 1,
): Promise<ProcessRecipeResult> {
  const def = RECIPE_CATALOGUE[recipeId];
  const maxBatches = maxBatchesFor(recipeId);
  if (!Number.isInteger(batches) || batches < 1 || batches > maxBatches) {
    throw new StackAcresRequestError(`Run between 1 and ${maxBatches} batches at a time.`, 400);
  }

  const machines = await listStackAcresMachines(profileId);
  const machine = machines.find(
    (candidate) => candidate.kind === def.machine && candidate.status === "idle",
  );
  if (!machine) {
    const owned = machines.some((candidate) => candidate.kind === def.machine);
    throw new StackAcresRequestError(
      owned
        ? `Your ${MACHINE_CATALOGUE[def.machine].label} is already running.`
        : `You need a ${MACHINE_CATALOGUE[def.machine].label} for that.`,
      409,
    );
  }

  const shortfall = () =>
    new StackAcresRequestError(
      `Not enough. ${batches > 1 ? `${batches} batches take` : "One batch takes"} ${def.inputs
        .map((input) => machineItemLabel(input.item, input.quantity * batches))
        .join(" + ")}.`,
      409,
    );

  if (isInstantRecipe(recipeId)) {
    const inputs = scaledInputs(recipeId, batches);
    const output = { item: def.output.item, quantity: def.output.quantity * batches };
    const total =
      inputs.length === 1
        ? await processStackAcresRecipe(profileId, inputs[0], output)
        : await processStackAcresRecipeMulti(profileId, inputs, output);
    if (total === null) throw shortfall();
    return { recipe: recipeId, produced: output, readyAt: null };
  }

  const run = await startRecipeRun(profileId, machine, recipeId, batches, now);
  if (run === "short") throw shortfall();
  if (run === "lost") throw new StackAcresRequestError("That machine just started something else.", 409);
  return { recipe: recipeId, produced: null, readyAt: run.toISOString() };
}

export async function processStackAcresRecipeAction(
  token: string,
  recipeInput: string,
  now = new Date(),
  batches = 1,
): Promise<StackAcresView & { processed: ProcessRecipeResult }> {
  if (!isRecipeId(recipeInput)) throw new StackAcresRequestError("Not a real recipe.", 400);
  const profile = await ensureProfile(token);
  const processed = await processRecipe(profile.id, recipeInput, now, batches);
  // An instant recipe is made right here; a queued one is counted when
  // `workStackAcres` collects it, so it is never counted twice.
  if (processed.produced !== null) {
    processed.goal = await recordChapterGoal(profile.id, processed.produced.item);
    await recordStoryEvents(
      profile.id,
      [{ kind: "processed", recipe: processed.recipe, count: processed.produced.quantity }],
      now,
    );
  }
  return { ...(await view(profile, now)), processed };
}
