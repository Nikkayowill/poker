"use client";

import { Lunch, type LunchProps } from "./lunch";

import { isDish, type DishId } from "@/lib/stackacres/restaurant-menu";
import { Fragment, useState } from "react";
import { COOKING_ENERGY_PER_BATCH, TOO_TIRED_TO_COOK, ENERGY_MAX, FOOD_ENERGY, FOOD_ITEMS, isFoodItem, type FoodItem } from "@/lib/stackacres/energy";
import { MACHINE_CATALOGUE, isMachineDone, machineProgress, type MachineKind } from "@/lib/stackacres/machines";
import type { MachineView } from "@/lib/stackacres/optimistic-actions";
import { machineItemIcon, machineItemLabel, type MachineItemId } from "@/lib/stackacres/machine-items";
import {
  canStartRecipe,
  RECIPE_CATALOGUE,
  RECIPE_VERB,
  batchesAvailable,
  isInstantRecipe,
  recipesForMachine,
  type RecipeId,
} from "@/lib/stackacres/recipes";
import { inventoryQuantity, type StackAcresInventory } from "@/lib/stackacres/inventory";
import { cookableFirst, recipeIngredients, recipeWorthLine, whereToGet } from "@/lib/stackacres/recipe-uses";
import { flourFor, type FlourChoices } from "@/lib/stackacres/flour-choice";
import { FlourSummary, FlourImpact } from "./flour-choices";
import { BuildCostLines } from "./build-cost-lines";
import { buildCost, buildShortfall, costSummary } from "@/lib/stackacres/build-cost";
import { seedsOpenedLine } from "@/lib/stackacres/seed-unlocks";
import { StackAcresIcon } from "./stackacres-icon";
import type { PainterName } from "./stackacres-art";
import { useServerNow } from "./use-server-now";

interface KitchenResult {
  ok: boolean;
  message?: string;
  gold?: number;
}

export type KitchenTab = "cook" | "eat";

const KITCHEN_MACHINES = ["oven", "stew_pot", "counter"] as const satisfies readonly MachineKind[];

const KITCHEN_PITCH: Record<(typeof KITCHEN_MACHINES)[number], string> = {
  oven: "Bakes bread, biscuits, pies and cake.",
  stew_pot: "Cooks stews, chowder and a fish fry.",
  counter: "Makes salad and coleslaw, and cures pelts.",
};

const DONE_NOTE: Partial<Record<RecipeId, string>> = {
  bread: "Fresh bread!",
  stew: "A hot pot of stew!",
  salad: "A crisp garden salad!",
  coleslaw: "Fresh coleslaw!",
};

export interface StackAcresKitchenProps {
  lunch?: LunchProps;
  tab: KitchenTab;
  flour: FlourChoices;
  /** The house keeps the message, so it lives through a round of cooking by hand and there is only ever one. */
  note: string | null;
  onNote: (note: string | null) => void;
  onHandCook?: (dish: DishId, practice: boolean) => void;
  /** What a good does for the open town order. */
  orderFor: (item: MachineItemId) => string | null;
  energy: number;
  inventory: StackAcresInventory;
  machines: readonly MachineView[];
  goldBalance: number | null;
  busy: (intent: string) => boolean;
  onBuild: (kind: MachineKind) => Promise<KitchenResult>;
  onMake: (recipe: RecipeId, batches?: number) => Promise<KitchenResult>;
  onCollect: () => Promise<KitchenResult>;
  onEat: (item: FoodItem) => Promise<KitchenResult>;
}

function icon(item: MachineItemId): PainterName {
  return machineItemIcon(item) as PainterName;
}

export function makeNote(recipe: RecipeId, batches: number): string {
  const def = RECIPE_CATALOGUE[recipe];
  if (!isInstantRecipe(recipe)) {
    return batches > 1
      ? `${batches} batches of ${def.label} are in the ${MACHINE_CATALOGUE[def.machine].label}. Come back for them.`
      : `${def.label} is in the ${MACHINE_CATALOGUE[def.machine].label}. Come back for it.`;
  }
  if (batches > 1) return `Made ${machineItemLabel(def.output.item, def.output.quantity * batches)}!`;
  return DONE_NOTE[recipe] ?? `Made ${machineItemLabel(def.output.item, 1)}!`;
}

export function StackAcresKitchen({
  tab,
  flour,
  note,
  onNote: setNote,
  onHandCook,
  orderFor,
  energy,
  inventory,
  machines,
  goldBalance,
  busy,
  onBuild,
  onMake,
  onCollect,
  lunch,
  onEat,
}: StackAcresKitchenProps) {
  const clock = useServerNow();
  // What can be cooked with what is in the house goes first. Decided once, as the kitchen opens, so a card does
  // not jump away the moment its last egg is used.
  const [menu] = useState(() =>
    new Map(KITCHEN_MACHINES.map((kind) => [kind, cookableFirst(recipesForMachine(kind), inventory)] as const)),
  );
  // The same goes for the machines, with the ones still to buy last.
  const [stations] = useState(() => {
    const rank = (kind: MachineKind) => {
      const machine = machines.find((candidate) => candidate.kind === kind);
      if (!machine) return 2;
      return machine.status === "working" || recipesForMachine(kind).some((recipe) => canStartRecipe(inventory, recipe)) ? 0 : 1;
    };
    return [...KITCHEN_MACHINES].sort((a, b) => rank(a) - rank(b));
  });
  // What there is to eat goes first, sorted as the tab opens: eating the last one must not slide another under the finger.
  const [foods, setFoods] = useState<readonly (typeof FOOD_ITEMS)[number][]>(FOOD_ITEMS);
  const [sortedFor, setSortedFor] = useState<typeof tab | null>(null);
  if (sortedFor !== tab) {
    setSortedFor(tab);
    if (tab === "eat") setFoods([...FOOD_ITEMS].sort((a, b) => Number((inventory[b] ?? 0) > 0) - Number((inventory[a] ?? 0) > 0)));
  }
  const full = energy >= ENERGY_MAX;
  const run = async (call: () => Promise<KitchenResult>, done: string | ((result: KitchenResult) => string)) => {
    setNote(null);
    const result = await call();
    setNote(
      result.ok
        ? typeof done === "string"
          ? done
          : done(result)
        : (result.message ?? "That didn't work. Try again."),
    );
  };

  const buildCard = (kind: MachineKind, pitch: string) => {
    const def = MACHINE_CATALOGUE[kind];
    const opens = seedsOpenedLine(kind, new Set(machines.map((machine) => machine.kind)));
    const lesson = recipesForMachine(kind).find(isDish);
    // A null balance means "not loaded yet" and does not block the button.
    const cost = buildCost(kind, goldBalance ?? Number.POSITIVE_INFINITY, inventory);
    const short = buildShortfall(cost);
    return (
      <div className="sa-stock-card sa-kitchen-card is-unbuilt" key={kind}>
        <h3>{def.label}</h3>
        <p className="sa-stock-terms">{pitch}</p>
        {opens && <p className="sa-kitchen-opens">{opens}.</p>}
        <BuildCostLines cost={cost} />
        {short && <p className="sa-build-short">{short}</p>}
        <button
          type="button"
          className="sa-cta"
          disabled={busy(`place-machine:${kind}`) || !cost.affordable}
          onClick={() => void run(() => onBuild(kind), `The ${def.label} is ready!`)}
        >
          Build · {costSummary(cost)}
        </button>
        {lesson && isDish(lesson) && onHandCook && (
          <button type="button" className="sa-restaurant-pick" onClick={() => onHandCook(lesson, true)}>
            Practice {RECIPE_CATALOGUE[lesson].label} free
          </button>
        )}
      </div>
    );
  };

  return (
    <div className="sa-kitchen">
      {note && <p className="sa-kitchen-note" role="status">{note}</p>}

      {tab === "cook" && (flour.oven && (flour.order || (flour.bakery && flour.held > 0))
        ? <FlourSummary choices={flour} />
        : <p className="sa-sheet-note">Cook here, then eat when your energy runs low.</p>)}
      {tab === "cook" && lunch && <Lunch {...lunch} stove />}
      {tab === "cook" && (
        <div className="sa-kitchen-grid">
          {stations.map((kind) => {
            const machine = machines.find((candidate) => candidate.kind === kind);
            if (!machine) return buildCard(kind, KITCHEN_PITCH[kind]);
            const inUse = machine.status === "working";
            return (
              <Fragment key={kind}>
                {inUse && (
                  <KitchenRun
                    machine={machine}
                    now={new Date(clock)}
                    busy={busy}
                    onCollect={() => void run(onCollect, "Taken out of the oven.")}
                  />
                )}
                {(menu.get(kind) ?? recipesForMachine(kind)).map((recipe) => (
                  <KitchenRecipe
                    energy={energy}
                    key={recipe}
                    flour={flour}
                    order={orderFor(RECIPE_CATALOGUE[recipe].output.item)}
                    recipe={recipe}
                    onHandCook={onHandCook}
                    inventory={inventory}
                    inUse={inUse}
                    busy={busy}
                    onMake={(batches) =>
                      void run(
                        () => onMake(recipe, batches),
                        makeNote(recipe, batches),
                      )
                    }
                  />
                ))}
              </Fragment>
            );
          })}
        </div>
      )}

      {tab === "eat" && (
        <>
          <div className="sa-kitchen-energy" aria-label={`Energy ${energy} of ${ENERGY_MAX}`}>
            <span>
              Energy <strong>{energy}</strong> / {ENERGY_MAX}
              {full ? " (full)" : ""}
            </span>
            <span className="sa-kitchen-energy-bar" aria-hidden="true">
              <span style={{ width: `${Math.round((energy / ENERGY_MAX) * 100)}%` }} />
            </span>
          </div>
          {lunch?.meals?.length ? <Lunch {...lunch} packedOnly /> : null}
          <ul className="sa-kitchen-grid sa-kitchen-food">
            {foods.map((item) => {
              const held = inventory[item] ?? 0;
              const gain = Math.min(FOOD_ENERGY[item], ENERGY_MAX - energy);
              return (
                <li key={item} className={held > 0 ? "sa-stock-card sa-kitchen-card" : "sa-stock-card sa-kitchen-card is-empty"}>
                  <h3>
                    <StackAcresIcon name={icon(item)} size={22} />
                    <span>{machineItemLabel(item, held)}</span>
                  </h3>
                  <p className="sa-stock-terms">+{FOOD_ENERGY[item]} energy each</p>
                  <button
                    type="button"
                    className="sa-cta"
                    disabled={busy(`eat:${item}`) || held < 1 || full}
                    onClick={() => void run(() => onEat(item), `Yum! +${gain} energy.`)}
                  >
                    {held < 1 ? "None yet" : full ? "Full" : `Eat · +${gain}`}
                  </button>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </div>
  );
}

interface KitchenRecipeProps {
  energy: number;
  order: string | null;
  flour: FlourChoices;
  onHandCook: StackAcresKitchenProps["onHandCook"];
  recipe: RecipeId;
  inventory: StackAcresInventory;
  inUse: boolean;
  busy: (intent: string) => boolean;
  onMake: (batches: number) => void;
}

function KitchenRecipe({ energy, order, recipe, flour, inventory, inUse, busy, onMake, onHandCook }: KitchenRecipeProps) {
  const ingredients = recipeIngredients(recipe, inventory);
  const def = RECIPE_CATALOGUE[recipe];
  const costPerBatch = isDish(recipe) ? COOKING_ENERGY_PER_BATCH : 0;
  const tired = energy < costPerBatch;
  const ready = !inUse && !tired && ingredients.every((ingredient) => ingredient.missing === 0);
  const batches = Math.min(batchesAvailable(recipe, (item) => inventoryQuantity(inventory, item)),
    costPerBatch ? Math.floor(energy / costPerBatch) : Infinity);
  const pending = busy(`process:${recipe}`);
  const cost = ready && (flour.order || flour.bakery) ? flourFor(recipe) : 0;
  const preview = cost ? `sa-flour-${recipe}` : undefined;
  return (
    <div className={ready ? "sa-stock-card sa-kitchen-card is-ready" : "sa-stock-card sa-kitchen-card"}>
      <h3>
        <StackAcresIcon name={icon(def.output.item)} size={22} />
        <span>
          {def.output.quantity > 1 ? `${def.output.quantity} ` : ""}
          {def.label}
        </span>
      </h3>
      <p className="sa-kitchen-where">
        {MACHINE_CATALOGUE[def.machine].label}
        {inUse ? " · In use" : !isInstantRecipe(recipe) && ` · ${Math.round(def.processingMs / 1000)}s`}
        {isFoodItem(def.output.item) && ` · +${FOOD_ENERGY[def.output.item]} energy when eaten${def.output.quantity > 1 ? " each" : ""}`}
      </p>
      {costPerBatch > 0 && <p className="sa-stock-terms">{tired ? TOO_TIRED_TO_COOK : `Cooking costs ${costPerBatch} energy per batch.`}</p>}
      {order && <p className="sa-kitchen-opens">{order}</p>}
      <ul className="sa-kitchen-ingredients">
        {ingredients.map((ingredient) => {
          const where = whereToGet(ingredient);
          return (
            <li key={ingredient.item} className={ingredient.missing > 0 ? "is-missing" : "is-ready"}>
              <StackAcresIcon name={icon(ingredient.item)} size={18} />
              <span>
                {Math.min(ingredient.have, ingredient.need)} / {machineItemLabel(ingredient.item, ingredient.need)}
              </span>
              {where && <span className="sa-kitchen-missing">{where}</span>}
            </li>
          );
        })}
      </ul>
      <p className="sa-stock-terms">{recipeWorthLine(recipe)}</p>
      {preview && <FlourImpact choices={flour} amount={cost} id={preview} />}
      <button type="button" className="sa-cta" aria-describedby={preview} disabled={pending || !ready} onClick={() => onMake(1)}>
        {RECIPE_VERB[recipe]} {def.label}
      </button>
      {isDish(recipe) && onHandCook && (
        <button type="button" className="sa-restaurant-pick" disabled={pending} aria-describedby={preview}
          onClick={() => onHandCook(recipe, !ready)}>
          {ready ? "Cook by hand" : "Practice free"}
        </button>
      )}
      {preview && batches > 1 && <FlourImpact choices={flour} amount={flourFor(recipe, batches)} id={`${preview}-all`} />}
      {batches > 1 && (
        <button type="button" className="sa-cta" aria-describedby={preview && `${preview}-all`} disabled={pending || inUse} onClick={() => onMake(batches)}>
          {RECIPE_VERB[recipe]} {costPerBatch ? `${batches} batches (−${batches * costPerBatch} energy)` : "all"} · {machineItemLabel(def.output.item, def.output.quantity * batches)}
        </button>
      )}
    </div>
  );
}

interface KitchenRunProps {
  machine: MachineView;
  now: Date;
  busy: (intent: string) => boolean;
  onCollect: () => void;
}

function KitchenRun({ machine, now, busy, onCollect }: KitchenRunProps) {
  const done = isMachineDone(machine, now);
  const progress = machineProgress(machine, now);
  const recipe = machine.recipeId ? RECIPE_CATALOGUE[machine.recipeId] : null;
  const what = recipe ? machineItemLabel(recipe.output.item, machine.unitsProcessing) : "A batch";
  const left = machine.readyAt ? Math.max(0, Math.ceil((Date.parse(machine.readyAt) - now.getTime()) / 1000)) : 0;
  return (
    <div className={done ? "sa-stock-card sa-kitchen-card is-ready" : "sa-stock-card sa-kitchen-card"}>
      <h3>{MACHINE_CATALOGUE[machine.kind].label}</h3>
      {done ? (
        <>
          <p className="sa-stock-yield">{what} ready</p>
          <button type="button" className="sa-cta" disabled={busy("work")} onClick={onCollect}>
            Collect
          </button>
        </>
      ) : (
        <>
          <p className="sa-stock-yield">
            {what} · {Math.floor(left / 60)}:{(left % 60).toString().padStart(2, "0")}
          </p>
          <span className="sa-contract-bar" aria-hidden="true">
            <span style={{ transform: `scaleX(${progress ?? 0})` }} />
          </span>
        </>
      )}
    </div>
  );
}
