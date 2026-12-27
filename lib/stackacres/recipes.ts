/**
 * What a machine actually makes: one or more raw items in, one processed
 * item out.
 *
 * THE RECIPE, NOT THE MACHINE, IS THE UNIT OF CONFIGURATION. A Mill used to
 * carry its own `input`/`output`/`processingMs` inline (./machines.ts), which
 * worked while there was exactly one machine running exactly one thing. It
 * stops working the moment a run has to be recorded -- a working machine row
 * has to say WHICH recipe it is running and how many units it will yield, or
 * a retune landing mid-run pays out something the player never started. Same
 * rule `StoredWordStackRound.wagerLadder` and `AnteUpMemoryAttempt.maxTurns`
 * already state: what a settlement pays is snapshotted when the run starts,
 * never re-read from this module at the end.
 *
 * TWO PACINGS, and the split is deliberate rather than cosmetic:
 *
 *   - `processingMs > 0` is a QUEUED run. The input leaves inventory, the
 *     machine row holds `recipe_id`/`units_processing` for the duration, and
 *     `workStackAcres` collects it once `ready_at` passes. The Mill is this.
 *   - `processingMs === 0` is an INSTANT TAP. Input and output move in one
 *     database transaction and no queue row is ever written. The Dairy and
 *     the Loom are this.
 *
 * Instant is the default for anything added here from now on. StackAcres is
 * reached from a poker app's lobby, in the gaps between hands -- a player who
 * has to come back in twenty seconds to press a second button has usually sat
 * back down at a table instead. A timer earns its place only where the wait is
 * the point (a crop growing, an animal fattening); a conversion the player has
 * already paid for in raw materials is not that.
 *
 * THE OVEN IS THE ONE KITCHEN MACHINE ON A CLOCK, so baking is something a
 * player sets going and walks away from. Its timers are 30 to 45 seconds a
 * batch, short enough to be done by the time the next hand is, and a finished
 * run just sits in the machine until it is collected: the journal's "collect"
 * line (./building-cues.ts) and the away report both already cover that. The
 * worker pass never starts an Oven on its own (`AUTO_START_MACHINES` in
 * ./machines.ts), since that would spend flour nobody asked to bake.
 *
 * BATCHES. Any recipe, instant or timed, can be run several batches in one
 * action. An instant run is still one transaction (every input scaled by the
 * batch count, one output credit); a timed run is one queue row that takes
 * `processingMs * batches` and pays `output.quantity * batches` when collected.
 *
 * `inputs` IS A LIST NOW, NOT ONE ITEM. Flour, Cheese and Cloth each still
 * take exactly one -- that never changes for them -- but Cake takes three
 * (eggs, milk, flour), which is the whole reason this widened from a single
 * `{item, quantity}` to `inputs: {item, quantity}[]`. `process_homestead_recipe_multi`
 * (the SQL side) debits every input under its own row lock in one
 * transaction before crediting the output, so a two-of-three shortfall never
 * leaves a half-spent Cake behind -- see that migration's own comment.
 *
 * WHAT THE ECONOMY REQUIRES OF A RECIPE: every raw item this file can ask for
 * has its own sell price now (./machine-items.ts's `machineItemSellPrice`),
 * so a recipe whose finished good cannot clear what its inputs would sell for
 * on their own is a sink dressed as a feature -- see `recipeRawGoldValue` and
 * the contract rungs in ./contracts.ts, which are priced off it and pinned by
 * a test.
 */

import { machineItemSellPrice, type MachineItemId, type MachineProcessedItem } from "./machine-items";
import type { MachineKind } from "./machines";
import { hasEnough, type StackAcresInventory } from "./inventory";

export const RECIPE_IDS = [
  "flour",
  "cheese",
  "cloth",
  "cake",
  "bread",
  "stew",
  "salad",
  "cattle_feed",
  "biscuits",
  "pot_pie",
  "coleslaw",
  "wool_blanket",
  "meat_pie",
  "venison_stew",
  "cured_pelt",
  "fish_fry",
  "fish_chowder",
  "catfish_stew",
] as const;
export type RecipeId = (typeof RECIPE_IDS)[number];

export function isRecipeId(value: string): value is RecipeId {
  return (RECIPE_IDS as readonly string[]).includes(value);
}

export interface RecipeInput {
  readonly item: MachineItemId;
  readonly quantity: number;
}

export interface RecipeDef {
  /** What the player is told they are making. */
  readonly label: string;
  /** The machine that runs it. A player with no idle machine of this kind
   *  cannot start it -- see `processRecipe`. */
  readonly machine: MachineKind;
  /** One entry for Flour/Cheese/Cloth; three for Cake. Never empty. */
  readonly inputs: readonly RecipeInput[];
  readonly output: { readonly item: MachineProcessedItem; readonly quantity: number };
  /**
   * How long one batch takes once started. ZERO MEANS INSTANT, and is not the
   * same as "very fast": an instant recipe never writes a queue row at all,
   * so there is nothing to collect and nothing to lose if the tab closes.
   */
  readonly processingMs: number;
}

export const RECIPE_CATALOGUE: Readonly<Record<RecipeId, RecipeDef>> = {
  flour: {
    label: "Flour",
    machine: "mill",
    inputs: [{ item: "wheat", quantity: 3 }],
    output: { item: "flour", quantity: 1 },
    processingMs: 20 * 1000,
  },
  cheese: {
    label: "Cheese",
    machine: "dairy",
    inputs: [{ item: "milk", quantity: 3 }],
    output: { item: "cheese", quantity: 1 },
    processingMs: 0,
  },
  cloth: {
    label: "Cloth",
    machine: "loom",
    inputs: [{ item: "wool", quantity: 4 }],
    output: { item: "cloth", quantity: 1 },
    processingMs: 0,
  },
  // The multi-ingredient recipe: eggs, milk and flour. It is baked, so it runs
  // on the Oven. The recipe id stays `cake`, so stock and old orders still match.
  cake: {
    label: "Cake",
    machine: "oven",
    inputs: [
      { item: "eggs", quantity: 2 },
      { item: "milk", quantity: 1 },
      { item: "flour", quantity: 1 },
    ],
    output: { item: "cake", quantity: 1 },
    processingMs: 45 * 1000,
  },
  // The Oven in the house kitchen. Every Oven recipe takes a short while in the oven.
  bread: {
    label: "Bread",
    machine: "oven",
    inputs: [{ item: "flour", quantity: 1 }],
    // A pound of flour makes well over a pound of bread.
    output: { item: "bread", quantity: 2 },
    processingMs: 30 * 1000,
  },
  // The Stew Pot in Ray's kitchen, Chapter 2's kitchen garden. Instant.
  stew: {
    label: "Hearty Stew",
    machine: "stew_pot",
    inputs: [
      { item: "potato", quantity: 2 },
      { item: "carrot", quantity: 2 },
      { item: "onion", quantity: 1 },
    ],
    output: { item: "stew", quantity: 1 },
    processingMs: 0,
  },
  // The Kitchen Counter in Ray's kitchen, Chapter 3's greens. Instant.
  salad: {
    label: "Garden Salad",
    machine: "counter",
    inputs: [
      { item: "lettuce", quantity: 2 },
      { item: "spinach", quantity: 1 },
      { item: "radish", quantity: 1 },
    ],
    output: { item: "salad", quantity: 1 },
    processingMs: 0,
  },
  // Chapter 4a: the Mill grinds corn into Cattle Feed, queued like Flour.
  // Listed after Flour, so `workStackAcres` only ever auto-starts Flour and
  // corn is milled only when the player asks.
  cattle_feed: {
    label: "Cattle Feed",
    machine: "mill",
    inputs: [{ item: "corn", quantity: 1 }],
    output: { item: "cattle_feed", quantity: 4 },
    processingMs: 20 * 1000,
  },
  // A tray of four from two flour and an egg.
  biscuits: {
    label: "Biscuits",
    machine: "oven",
    inputs: [
      { item: "flour", quantity: 2 },
      { item: "eggs", quantity: 1 },
    ],
    output: { item: "biscuits", quantity: 4 },
    processingMs: 30 * 1000,
  },
  // Flour crust over the garden stew crops.
  pot_pie: {
    label: "Pot Pie",
    machine: "oven",
    inputs: [
      { item: "flour", quantity: 1 },
      { item: "potato", quantity: 2 },
      { item: "carrot", quantity: 1 },
      { item: "onion", quantity: 1 },
    ],
    output: { item: "pot_pie", quantity: 1 },
    processingMs: 45 * 1000,
  },
  // The Kitchen Counter's second dish. Instant, like Salad.
  coleslaw: {
    label: "Coleslaw",
    machine: "counter",
    inputs: [
      { item: "cabbage", quantity: 2 },
      { item: "carrot", quantity: 1 },
    ],
    output: { item: "coleslaw", quantity: 1 },
    processingMs: 0,
  },
  // Cloth woven again into a blanket. Instant, like Cloth.
  wool_blanket: {
    label: "Wool Blanket",
    machine: "loom",
    inputs: [{ item: "cloth", quantity: 2 }],
    output: { item: "wool_blanket", quantity: 1 },
    processingMs: 0,
  },
  // The Oven again, with game meat from the Deep Woods (./hunting.ts).
  meat_pie: {
    label: "Hearty Meat Pie",
    machine: "oven",
    inputs: [
      { item: "flour", quantity: 1 },
      { item: "meat", quantity: 2 },
      { item: "potato", quantity: 1 },
      { item: "onion", quantity: 1 },
    ],
    output: { item: "meat_pie", quantity: 1 },
    processingMs: 45 * 1000,
  },
  // Needs a Prime Venison, so a clean shot in the heart of the green pays at the stew pot too.
  venison_stew: {
    label: "Venison Stew",
    machine: "stew_pot",
    inputs: [
      { item: "prime_venison", quantity: 1 },
      { item: "meat", quantity: 1 },
      { item: "potato", quantity: 2 },
      { item: "carrot", quantity: 2 },
      { item: "onion", quantity: 1 },
    ],
    output: { item: "venison_stew", quantity: 1 },
    processingMs: 0,
  },
  // The Kitchen Counter cures a clean pelt. Instant, like Coleslaw.
  cured_pelt: {
    label: "Cured Pelt",
    machine: "counter",
    inputs: [{ item: "pelt", quantity: 1 }],
    output: { item: "cured_pelt", quantity: 1 },
    processingMs: 0,
  },
  // One stew pot recipe per pond fish, so every catch has somewhere to go besides the till.
  fish_fry: {
    label: "Fish Fry",
    machine: "stew_pot",
    inputs: [
      { item: "bluegill", quantity: 3 },
      { item: "flour", quantity: 1 },
    ],
    output: { item: "fish_fry", quantity: 1 },
    processingMs: 0,
  },
  fish_chowder: {
    label: "Fish Chowder",
    machine: "stew_pot",
    inputs: [
      { item: "trout", quantity: 2 },
      { item: "potato", quantity: 2 },
      { item: "onion", quantity: 1 },
    ],
    output: { item: "fish_chowder", quantity: 1 },
    processingMs: 0,
  },
  catfish_stew: {
    label: "Catfish Stew",
    machine: "stew_pot",
    inputs: [
      { item: "catfish", quantity: 1 },
      { item: "potato", quantity: 2 },
      { item: "onion", quantity: 1 },
      { item: "carrot", quantity: 1 },
    ],
    output: { item: "catfish_stew", quantity: 1 },
    processingMs: 0,
  },
};

/** What the button says while making one batch of `recipe`. */
export const RECIPE_VERB: Readonly<Record<RecipeId, string>> = {
  flour: "Grind",
  cheese: "Make",
  cloth: "Weave",
  cake: "Bake",
  bread: "Bake",
  stew: "Cook",
  salad: "Toss",
  cattle_feed: "Grind",
  biscuits: "Bake",
  pot_pie: "Bake",
  coleslaw: "Chop",
  wool_blanket: "Weave",
  meat_pie: "Bake",
  venison_stew: "Cook",
  cured_pelt: "Cure",
  fish_fry: "Fry",
  fish_chowder: "Cook",
  catfish_stew: "Cook",
};

/** Whether this recipe settles in one transaction rather than through a
 *  queued machine run. The one branch `processRecipe` switches on. */
export function isInstantRecipe(recipe: RecipeId): boolean {
  return RECIPE_CATALOGUE[recipe].processingMs === 0;
}

/** The most batches one tap may queue on a machine that runs on a clock. Each batch still takes its own
 *  `processingMs`, so a run of N is the same wait as N single taps, only without the N taps. */
export const MAX_RUN_BATCHES = 20;

/** The most batches one tap may make of an instant recipe. No wait grows with it, so it is higher. */
export const MAX_INSTANT_BATCHES = 50;

/** The most batches of `recipe` one action may run. */
export function maxBatchesFor(recipe: RecipeId): number {
  return isInstantRecipe(recipe) ? MAX_INSTANT_BATCHES : MAX_RUN_BATCHES;
}

/** How many whole batches of `recipe` this inventory can feed, up to {@link maxBatchesFor}. Zero when short. */
export function batchesAvailable(
  recipe: RecipeId,
  held: (item: MachineItemId) => number,
): number {
  const def = RECIPE_CATALOGUE[recipe];
  const fits = Math.min(...def.inputs.map((input) => Math.floor(held(input.item) / input.quantity)));
  return Math.max(0, Math.min(maxBatchesFor(recipe), fits));
}

/** `recipe`'s inputs for a run of `batches`, which is what the server debits. */
export function scaledInputs(recipe: RecipeId, batches: number): readonly RecipeInput[] {
  return RECIPE_CATALOGUE[recipe].inputs.map((input) => ({ item: input.item, quantity: input.quantity * batches }));
}

/** Every recipe a machine of `kind` can run, in catalogue order. Derived
 *  rather than listed on the machine so the two can never disagree. */
export function recipesForMachine(kind: MachineKind): readonly RecipeId[] {
  return RECIPE_IDS.filter((id) => RECIPE_CATALOGUE[id].machine === kind);
}

/** Whether the inventory holds enough of every input to start `recipe`. */
export function canStartRecipe(inventory: StackAcresInventory, recipe: RecipeId): boolean {
  return RECIPE_CATALOGUE[recipe].inputs.every((input) => hasEnough(inventory, input.item, input.quantity));
}

/**
 * What ONE unit of this recipe's output costs the player in forgone Sell
 * Gold -- the sum of what every input would have sold for on its own,
 * divided by how many units of output one batch makes.
 *
 * This is the number a contract rung has to clear, and the floor a Sell
 * price has to clear too (see ./machine-items.ts's own header). Making a
 * Dairy run Cheese instead of selling the milk raw is not free: that milk
 * would otherwise have sold for `machineItemSellPrice("milk")`, so a Cheese
 * price under this number is a strictly worse move than never building the
 * Dairy. ./contracts.ts prices every rung off this, and a test pins it.
 */
export function recipeRawGoldValue(recipe: RecipeId): number {
  const def = RECIPE_CATALOGUE[recipe];
  const perBatch = def.inputs.reduce(
    (total, input) => total + machineItemSellPrice(input.item) * input.quantity,
    0,
  );
  return perBatch / def.output.quantity;
}
