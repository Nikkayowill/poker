import "server-only";

/**
 * Machines and what they make: placing one, recipes, and the polled `workStackAcres` settle.
 */

import {
  AUTO_START_MACHINES,
  isMachineDone,
  isMachineKind,
  MACHINE_CAP,
  MACHINE_CATALOGUE,
  type MachineKind,
} from "@/lib/stackacres/machines";
import { ensureProfile } from "../profile-store";
import {
  adjustStackAcresInventory,
  collectStackAcresMachine,
  collectStackAcresMachineAtOnce,
  createStackAcresMachine,
  listStackAcresMachines,
  processStackAcresRecipe,
  processStackAcresRecipeMulti,
  recordStackAcresFlag,
  startStackAcresMachine,
  startStackAcresMachineAtOnce,
  type StoredMachine,
} from "../stackacres-store";
import { type MachineItemId, machineItemLabel, machineItemNoun, type MachineProcessedItem } from "@/lib/stackacres/machine-items";
import { randomUUID } from "node:crypto";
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
import type { FarmEvent } from "@/lib/stackacres/farm-events";
import { COOKING_ENERGY_PER_BATCH, TOO_TIRED_TO_COOK } from "@/lib/stackacres/energy";
import { isDish } from "@/lib/stackacres/restaurant-menu";
import {
  lost,
  moveStackAcresEnergy,
  recordFarmEvents,
  refusal,
  StackAcresRequestError,
  type StackAcresView,
  view,
  viewAfresh,
} from "./core";
import { runFeedSilo } from "./feeding";
import {
  creditGoods,
  payForChange,
  returnItems,
  spendStackAcresMaterials,
  undoUnlessSaved,
  savedAtOnce,
} from "./payments";

export async function placeStackAcresMachine(
  token: string,
  kindInput: string,
  now = new Date(),
): Promise<StackAcresView> {
  if (!isMachineKind(kindInput)) throw new StackAcresRequestError("Not a real machine.", 400);
  const kind: MachineKind = kindInput;
  const def = MACHINE_CATALOGUE[kind];
  const profile = await ensureProfile(token);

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

  const held = await spendStackAcresMaterials(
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
    held,
  });
  // The Silo is paid for and up by now, so a failed first feeding waits for the next write.
  if (kind === "feed_silo") {
    await runFeedSilo(profile.id, now).catch((error: unknown) => {
      console.error("stackacres.silo_first_feed_failed", { profileId: profile.id, error });
    });
  }

  return viewAfresh(token, now);
}

interface StackAcresWorkResult {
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
 * and "lost" (another call started it) both hand back whatever left. "unsure": no answer, saved whole or not at all.
 */
async function startRecipeRun(
  profileId: string,
  machine: StoredMachine,
  recipeId: RecipeId,
  batches: number,
  now: Date,
): Promise<Date | "short" | "lost" | "unsure"> {
  const def = RECIPE_CATALOGUE[recipeId];
  // N batches take N times as long, the same wait as N single taps.
  const readyAt = new Date(now.getTime() + def.processingMs * batches);
  const units = def.output.quantity * batches;
  const together = await savedAtOnce("machine_start", { profileId, machineId: machine.id }, (key) =>
    startStackAcresMachineAtOnce(machine, { startedAt: now, readyAt, recipeId, units }, scaledInputs(recipeId, batches), key),
  );
  if (!together) return "unsure";
  if (together.saved) return together.saved === "started" ? readyAt : together.saved;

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
    if (await startStackAcresMachine(machine, now, readyAt, recipeId, units)) return readyAt;
  } catch (error) {
    const running = async () =>
      (await listStackAcresMachines(profileId)).some(
        ({ id, status, version, startedAt }) =>
          id === machine.id && status === "working" && version === machine.version + 1 && Date.parse(startedAt ?? "") === now.getTime(),
      );
    await undoUnlessSaved(error, running, () => returnItems(profileId, taken));
    return readyAt;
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

  let machinesStarted = 0;
  let machinesCollected = 0;
  let goal: ChapterGoal | undefined;
  const processedEvents: FarmEvent[] = [];
  const machines = await listStackAcresMachines(profile.id);
  for (const machine of machines) {
    if (machine.status === "idle") {
      // Instant recipes are the player's choice; auto-starting one would silently spend their goods.
      if (!(AUTO_START_MACHINES as readonly string[]).includes(machine.kind)) continue;
      const recipe = recipesForMachine(machine.kind).find((id) => !isInstantRecipe(id));
      if (!recipe) continue;
      const run = await startRecipeRun(profile.id, machine, recipe, 1, now);
      if (typeof run === "string") continue;
      machinesStarted += 1;
    } else if (isMachineDone(machine, now)) {
      // Pays what the row snapshotted at the start, so a retune mid-run changes nothing.
      const runs = machine.recipeId && machine.unitsProcessing > 0 ? RECIPE_CATALOGUE[machine.recipeId].output.item : null;
      // With the database function the machine empties and its goods are shelved together. A failed try has
      // changed nothing, so the machine is simply still done on the next poll.
      const together = runs
        ? await savedAtOnce("machine_collect", { profileId: profile.id, machineId: machine.id }, (key) =>
            collectStackAcresMachineAtOnce(machine, now, runs, key),
          )
        : { saved: null };
      if (!together || together.saved === "moved") continue;
      if (!together.saved) {
        const settled = await collectStackAcresMachine(machine, now);
        if (!settled) continue;
        if (!machine.recipeId || machine.unitsProcessing <= 0) {
          console.error("stackacres.machine_run_missing_recipe", {
            profileId: profile.id,
            machineId: machine.id,
          });
          continue;
        }
      }
      const recipe = machine.recipeId;
      if (!recipe) continue;
      const output = RECIPE_CATALOGUE[recipe].output.item;
      const credited = together.saved ? together.saved.quantity : machine.unitsProcessing;
      if (!together.saved && (await creditGoods(profile.id, [{ item: output, quantity: credited }])) === null) continue;
      machinesCollected += 1;
      processedEvents.push({ kind: "processed", recipe, count: credited });
      goal = (await recordChapterGoal(profile.id, output)) ?? goal;
    }
  }

  await recordFarmEvents(profile.id, processedEvents, now);
  return {
    ...(await view(profile, now)),
    work: {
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

  // Reserve before starting the machine so two simultaneous meals cannot spend the last point.
  const cost = isDish(recipeId) ? batches * COOKING_ENERGY_PER_BATCH : 0;
  if (cost && !(await moveStackAcresEnergy(profileId, -cost, now))) {
    throw await refusal(profileId, now, TOO_TIRED_TO_COOK, 400);
  }
  try {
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
    if (run === "unsure") throw new StackAcresRequestError("Couldn't confirm that started. Try again.", 503);
    if (run === "lost") throw new StackAcresRequestError("That machine just started something else.", 409);
    return { recipe: recipeId, produced: null, readyAt: run.toISOString() };
  } catch (error) {
    if (cost) await moveStackAcresEnergy(profileId, cost, now).catch(lost("cooking energy"));
    throw error;
  }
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
    await recordFarmEvents(
      profile.id,
      [{ kind: "processed", recipe: processed.recipe, count: processed.produced.quantity }],
      now,
    );
  }
  return { ...(await view(profile, now)), processed };
}
