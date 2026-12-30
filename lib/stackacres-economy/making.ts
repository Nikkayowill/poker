/** Machines and recipes: what turning a raw good into a made one adds. */
import { CONTRACT_PREMIUM, CONTRACT_RUNGS } from "@/lib/stackacres/contracts";
import { MACHINE_CATALOGUE, type MachineKind } from "@/lib/stackacres/machines";
import { RECIPE_CATALOGUE, type RecipeId } from "@/lib/stackacres/recipes";
import type { Prices } from "./prices";

export interface RecipeRow {
  recipe: RecipeId;
  machine: MachineKind;
  inputs: string;
  output: number;
  rawValue: number;
  madeValue: number;
  /** Made value less what the inputs would sell for unmade. */
  added: number;
  multiple: number;
  /** Seconds the machine holds the batch; 0 is instant. */
  seconds: number;
  /** The Supply Board pays 1.25 times the inputs' raw value for a made good. Null when it never orders this one. */
  boardPerBatch: number | null;
}

export function recipeRows(prices: Prices): RecipeRow[] {
  return (Object.keys(RECIPE_CATALOGUE) as RecipeId[]).map((id) => {
    const def = RECIPE_CATALOGUE[id];
    const rawValue = def.inputs.reduce((sum, input) => sum + input.quantity * prices[`sell.${input.item}`], 0);
    const madeValue = def.output.quantity * prices[`sell.${def.output.item}`];
    return {
      recipe: id,
      machine: def.machine,
      inputs: def.inputs.map((input) => `${input.quantity} ${input.item}`).join(" + "),
      output: def.output.quantity,
      rawValue,
      madeValue,
      added: madeValue - rawValue,
      multiple: rawValue > 0 ? madeValue / rawValue : 0,
      seconds: def.processingMs / 1000,
      boardPerBatch: CONTRACT_RUNGS.some((rung) => rung.item === def.output.item) ? Math.floor(CONTRACT_PREMIUM * rawValue) : null,
    };
  });
}

export interface MachineRow {
  machine: MachineKind;
  label: string;
  gold: number;
  materialValue: number;
  cost: number;
  bestRecipe: RecipeId | null;
  addedPerBatch: number;
  batchesToPayBack: number | null;
}

/** Materials are valued at what they would sell for, which is what building with them gives up. */
export function machineRows(prices: Prices): MachineRow[] {
  const recipes = recipeRows(prices);
  return (Object.keys(MACHINE_CATALOGUE) as MachineKind[]).map((kind) => {
    const def = MACHINE_CATALOGUE[kind];
    const materialValue = (def.materials ?? []).reduce((sum, m) => sum + m.quantity * prices[`sell.${m.item}`], 0);
    const cost = prices[`machine.${kind}`] + materialValue;
    const best = recipes.filter((r) => r.machine === kind).sort((a, b) => b.added - a.added)[0];
    return {
      machine: kind,
      label: def.label,
      gold: prices[`machine.${kind}`],
      materialValue,
      cost,
      bestRecipe: best?.recipe ?? null,
      addedPerBatch: best?.added ?? 0,
      batchesToPayBack: best && best.added > 0 ? Math.ceil(cost / best.added) : null,
    };
  });
}
