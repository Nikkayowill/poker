"use client";

import type { MilestoneGoal } from "@/lib/stackacres/milestones";
import {
  AXE_LEVEL_DEFS,
  AXE_SWING_ENERGY,
  nextAxeLevel,
  swingsToFell,
  type AxeLevel,
  type AxePayment,
} from "@/lib/stackacres/axe";
import { WOOD_HITS_TO_FELL } from "@/lib/stackacres/wood";
import { useCallback, useEffect, useRef, useState, type SyntheticEvent } from "react";
import clsx from "clsx";
import { Cog, Coins, Lock } from "lucide-react";
import { useModalDismiss } from "@/components/use-modal-dismiss";
import { BuildCostLines } from "./build-cost-lines";
import { buildCost, buildShortfall, costSummary } from "@/lib/stackacres/build-cost";
import { GREENHOUSE_SLOT_CAP, greenhouseBuildCheck } from "@/lib/stackacres/greenhouse";
import type { GreenhouseSite } from "@/lib/stackacres/greenhouse-site";
import { GREENHOUSE_FASTER_PERCENT } from "./stackacres-greenhouse-panel";
import type { VatContainer } from "@/lib/stackacres/aging";
import { inventoryQuantity, type StackAcresInventory } from "@/lib/stackacres/inventory";
import {
  machineItemIcon,
  machineItemLabel,
  machineItemNoun,
  machineItemPurpose,
  type MachineItemId,
  type MachineProcessedItem,
} from "@/lib/stackacres/machine-items";
import {
  MACHINE_CATALOGUE,
  MACHINE_KINDS,
  isMachineDone,
  isRetiredMachine,
  machineProgress,
  type MachineKind,
} from "@/lib/stackacres/machines";
import type { MachineView } from "@/lib/stackacres/optimistic-actions";
import { seedsOpenedLine } from "@/lib/stackacres/seed-unlocks";
import { RECIPE_CATALOGUE, RECIPE_VERB, batchesAvailable, isInstantRecipe, recipesForMachine, type RecipeId } from "@/lib/stackacres/recipes";
import { FEED_SILO_DAILY_FEEDS } from "@/lib/stackacres/feed-silo";
import { STACKACRES_WORKSHOP_SHELF_ITEMS, isActiveMachine } from "@/lib/stackacres/scope";
import { WHEAT_YIELD_QUANTITY } from "@/lib/stackacres/wheat-plot";
import { machineOfKind, workDue } from "@/lib/stackacres/workshop";
import { whoBuysLine } from "@/lib/stackacres/town-buyers";
import { StackAcresIcon } from "./stackacres-icon";
import type { PainterName } from "./stackacres-art";

/**
 * The Workshop: the processing track in one sheet. The machines, and the
 * shelf everything sits on between steps. Wheat is NOT planted here: it is a
 * crop, sown on the soil beds like any other, and only lands on this shelf
 * once harvested.
 *
 * Every one of these actions has existed on the server since the Mill
 * shipped; this is the first control that can reach any of them. It is a
 * sheet rather than in-world placement on purpose: a machine row has no
 * position (see lib/stackacres/machines.ts, "a machine is a place a recipe
 * can run, and nothing more"), there is no machine art yet, and the town
 * board next door already established that a thing with nowhere on the map
 * to stand opens as a sheet from the signpost.
 *
 * THE IDLE-WORKER PASS. `work` collects a finished Mill run, and nothing on
 * the farm was asking for it. This sheet does, in two ways: a key the player
 * can press, and an effect below that fires it once the moment a run falls
 * due while the sheet is open -- with a back-off, so a phone clock a second
 * ahead of the server cannot turn "still done by my clock" into a request
 * every tick.
 *
 * Optimistic: `place-machine` and `process` are predicted in
 * lib/stackacres/optimistic-actions.ts and rolled back by the farm on a
 * refusal, so a press answers before the round trip. `work` waits for the
 * real answer, since a machine's own clock is state this sheet cannot
 * honestly guess. Nothing is sold here: the shelf says who in town buys each
 * good (lib/stackacres/town-buyers.ts).
 *
 * Pointer containment: every handler is wrapped in `contain`, same as every
 * other StackAcres sheet. See TownContractsModal's header for why.
 */

export type WorkshopActionResult =
  | {
      readonly ok: true;
      readonly work?: {
        readonly wheatCollected: number;
        readonly machinesStarted: number;
        readonly machinesCollected: number;
        readonly siloServings: number;
        readonly goal?: MilestoneGoal;
      };
      readonly processed?: {
        readonly recipe: RecipeId;
        readonly produced: { readonly item: MachineProcessedItem; readonly quantity: number } | null;
        readonly readyAt: string | null;
        readonly goal?: MilestoneGoal;
      };
      readonly sold?: { readonly item: MachineItemId; readonly quantity: number; readonly gold: number; readonly net: number };
    }
  | { readonly ok: false; readonly message: string };

export interface WorkshopModalProps {
  /** The shelf, straight off the last server response (or the optimistic
   *  layer's guess at it, which the farm rolls back on a refusal). */
  inventory: StackAcresInventory;
  machines: readonly MachineView[];
  /** Null until a Fermenting Vat is placed. */
  vat: VatContainer | null;
  goldBalance: number;
  unlimitedGold: boolean;
  /** Whether a given intent is mid-flight -- the farm's own per-intent
   *  pending set, so one key greys on its own action only. */
  isPending: (intent: string) => boolean;
  onPlaceMachine: (kind: MachineKind) => Promise<WorkshopActionResult>;
  /** `batches` makes or queues that many in one tap. */
  onProcess: (recipe: RecipeId, batches?: number) => Promise<WorkshopActionResult>;
  onWork: () => Promise<WorkshopActionResult>;
  /** Opens the vat's own sheet on top of this one. */
  onOpenVat: () => void;
  /** The axe held, and the Workshop's way to a better one (lib/stackacres/axe.ts). */
  axe: AxeLevel;
  onUpgradeAxe: (pay: AxePayment) => Promise<WorkshopActionResult>;
  /** Where the Greenhouse stands, or null while the farm has none. */
  greenhouse: GreenhouseSite | null;
  /** Closes the sheet and starts putting the Greenhouse down on the yard. Null where that cannot be done. */
  onRaiseGreenhouse: (() => void) | null;
  onClose: () => void;
}

function swingsLine(level: AxeLevel): string {
  const swings = swingsToFell(WOOD_HITS_TO_FELL, level);
  return `${swings} swing${swings === 1 ? "" : "s"}`;
}

/** The axe held and the next one: made here from Wood and Stone, or bought here for Gold. */
function AxeCard({
  axe,
  inventory,
  gold,
  pending,
  onUpgrade,
}: {
  axe: AxeLevel;
  inventory: StackAcresInventory;
  gold: number;
  pending: boolean;
  onUpgrade: (pay: AxePayment) => void;
}) {
  const next = nextAxeLevel(axe);
  const def = next ? AXE_LEVEL_DEFS[next] : null;
  const materials = def?.materials ?? [];
  const short = materials
    .map((material) => ({ ...material, short: material.quantity - inventoryQuantity(inventory, material.item) }))
    .filter((material) => material.short > 0);
  const canBuy = def?.gold !== null && def?.gold !== undefined && gold >= def.gold;
  return (
    <article className="sa-stock-card sa-workshop-machine">
      <h3>{AXE_LEVEL_DEFS[axe].label}</h3>
      <p className="sa-workshop-job">
        Fells a tree in {swingsLine(axe)}. Every swing uses {AXE_SWING_ENERGY} energy.
      </p>
      {def && next ? (
        <>
          <p className="sa-stock-wanted">
            A {def.label} fells one in {swingsLine(next)}, for the same Wood.
          </p>
          <button
            type="button"
            className="sa-cta"
            disabled={pending || short.length > 0}
            onClick={contain(() => onUpgrade("materials"))}
          >
            Make · {materials.map((material) => machineItemLabel(material.item, material.quantity)).join(" + ")}
          </button>
          {short.length > 0 && (
            <p className="sa-build-short">
              Need {short.map((material) => machineItemLabel(material.item, material.short)).join(" and ")} more
            </p>
          )}
          <button
            type="button"
            className="sa-cta"
            disabled={pending || !canBuy}
            onClick={contain(() => onUpgrade("gold"))}
          >
            {canBuy ? "Buy" : <Lock size={14} aria-hidden="true" />} · {def.gold?.toLocaleString()} Gold
          </button>
        </>
      ) : (
        <p className="sa-stock-yield">The best axe there is.</p>
      )}
    </article>
  );
}

/** The Greenhouse: paid for here, then put down on the yard where the player likes. */
function GreenhouseCard({
  inventory,
  gold,
  greenhouse,
  onRaise,
}: {
  inventory: StackAcresInventory;
  gold: number;
  greenhouse: GreenhouseSite | null;
  onRaise: (() => void) | null;
}) {
  const check = greenhouseBuildCheck(inventory, gold, greenhouse !== null);
  return (
    <article className="sa-stock-card sa-workshop-machine">
      <h3>Greenhouse</h3>
      <p className="sa-workshop-job">
        Crops grow {GREENHOUSE_FASTER_PERCENT}% faster under glass, rain or shine, up to {GREENHOUSE_SLOT_CAP} at once.
      </p>
      {greenhouse ? (
        <p className="sa-stock-yield">Standing in your yard. Tap it to tend the beds.</p>
      ) : (
        <>
          <p className="sa-build-cost">
            <span className="sa-build-where">Put down in the yard</span>
            <span className={clsx("sa-build-cost-item", { "is-short": !check.gold.met })}>
              {check.gold.needed.toLocaleString()} Gold
              {Number.isFinite(check.gold.held) && <em> (have {check.gold.held.toLocaleString()})</em>}
            </span>
            {check.lines.map((line) => (
              <span key={line.item} className={clsx("sa-build-cost-item", { "is-short": !line.met })}>
                {machineItemLabel(line.item, line.needed)}
                <em> (have {line.held.toLocaleString()})</em>
              </span>
            ))}
          </p>
          <button type="button" className="sa-cta" disabled={!check.ok || onRaise === null} onClick={contain(() => onRaise?.())}>
            {check.ok ? "Choose a spot" : "Not enough yet"}
          </button>
        </>
      )}
    </article>
  );
}

type Note = { readonly tone: "paid" | "refused" | "pending"; readonly text: string };

/** How long after one automatic `work` this sheet waits before it will fire
 *  another on its own. A manual press is never held back by this. */
const AUTO_WORK_BACKOFF_MS = 20 * 1000;

function contain<E extends SyntheticEvent>(handler?: (event: E) => void) {
  return (event: E) => {
    event.stopPropagation();
    handler?.(event);
  };
}

function formatCountdown(ms: number): string {
  const totalSeconds = Math.max(0, Math.ceil(ms / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${seconds.toString().padStart(2, "0")}`;
}

function icon(item: MachineItemId): PainterName {
  return machineItemIcon(item) as PainterName;
}

/** What the Feed Silo does, in one line. */
const SILO_LINE = "Feeds hungry animals from your barn while you're away";

/** One plain sentence per machine: what it does and why it is worth building. */
const MACHINE_JOB: Partial<Record<MachineKind, string>> = {
  mill: "Grinds Corn into Cattle Feed for your animals, and Wheat into Flour for bread and cakes.",
  dairy: "Skims your Milk to make Cheese.",
  loom: "Weaves Wool into Cloth, and Cloth into a Wool Blanket.",
  smelter: "It takes no new batches.",
  vat: "It takes no new batches. Open it to collect what is inside.",
  feed_silo: SILO_LINE,
};

/** Where an ingredient comes from, for a player who is short of it. */
const ITEM_SOURCE: Partial<Record<MachineItemId, string>> = {
  wheat: "your beds (Cora sells Wheat seed in town)",
  flour: `the ${MACHINE_CATALOGUE.mill.label}`,
  milk: "your cows",
  eggs: "your hens",
  wool: "your sheep",
  cheese: `the ${MACHINE_CATALOGUE.dairy.label}`,
  cloth: `the ${MACHINE_CATALOGUE.loom.label}`,
};

function shortfalls(recipe: RecipeId, inventory: StackAcresInventory) {
  return RECIPE_CATALOGUE[recipe].inputs
    .map((input) => ({ item: input.item, short: input.quantity - inventoryQuantity(inventory, input.item) }))
    .filter((entry) => entry.short > 0);
}

/** "3 Wheat (you have 1) -> 1 Flour, takes 20s". The have-count is what tells
 *  a player why the button below is grey and what to go and get. */
function RecipeLine({ recipe, inventory }: { recipe: RecipeId; inventory: StackAcresInventory }) {
  const def = RECIPE_CATALOGUE[recipe];
  const pace = isInstantRecipe(recipe) ? "instant" : `takes ${Math.round(def.processingMs / 1000)}s`;
  return (
    <p className="sa-workshop-recipe">
      <span className="sa-workshop-recipe-in">
        {def.inputs.map((input, index) => {
          const have = inventoryQuantity(inventory, input.item);
          return (
            <span key={input.item} className={clsx("sa-workshop-recipe-item", { "is-short": have < input.quantity })}>
              {index > 0 && " + "}
              {machineItemLabel(input.item, input.quantity)}
              <em> (have {have})</em>
            </span>
          );
        })}
      </span>
      <span className="sa-workshop-recipe-out">
        <span className="sa-workshop-recipe-arrow" aria-hidden="true">
          →{" "}
        </span>
        {machineItemLabel(def.output.item, def.output.quantity)}
        <em> · {pace}</em>
      </span>
    </p>
  );
}

function workNote(work: NonNullable<Extract<WorkshopActionResult, { ok: true }>["work"]>): string | null {
  const parts: string[] = [];
  if (work.wheatCollected > 0) {
    parts.push(`brought in ${machineItemLabel("wheat", work.wheatCollected * WHEAT_YIELD_QUANTITY)}`);
  }
  if (work.machinesCollected > 0) parts.push("took what the machines made");
  if (work.machinesStarted > 0) parts.push(`started the ${MACHINE_CATALOGUE.mill.label}`);
  if (work.siloServings > 0) parts.push(`the Feed Silo fed ${work.siloServings} time${work.siloServings === 1 ? "" : "s"}`);
  if (parts.length === 0) return null;
  const sentence = parts.join(", ");
  return sentence.charAt(0).toUpperCase() + sentence.slice(1) + ".";
}

export function WorkshopModal({
  inventory,
  machines,
  vat,
  goldBalance,
  unlimitedGold,
  isPending,
  onPlaceMachine,
  onProcess,
  onWork,
  onOpenVat,
  axe,
  onUpgradeAxe,
  greenhouse,
  onRaiseGreenhouse,
  onClose,
}: WorkshopModalProps) {
  const [now, setNow] = useState(() => Date.now());
  const [note, setNote] = useState<Note | null>(null);
  // The Loom stays off the shelf by default (see lib/stackacres/scope.ts's own
  // header). Already-built machines never hide, whatever their kind: a player
  // who placed one keeps seeing its state.
  const [showMoreMachines, setShowMoreMachines] = useState(false);
  // The kitchen machines live in the player's house, not here (stackacres-house.tsx).
  // Retired machines (RETIRED_MACHINE_KINDS) are never offered; a Vat shows
  // only while it still holds a batch to collect.
  const workshopKinds = MACHINE_KINDS.filter(
    (kind) =>
      kind !== "oven" &&
      kind !== "stew_pot" &&
      kind !== "counter" &&
      (!isRetiredMachine(kind) || (kind === "vat" && Boolean(vat?.manifest))),
  );
  const visibleMachineKinds = workshopKinds.filter(
    (kind) => showMoreMachines || isActiveMachine(kind) || machineOfKind(machines, kind) !== null,
  );
  const hiddenMachineKindCount = workshopKinds.length - visibleMachineKinds.length;

  const closeAll = useCallback(() => onClose(), [onClose]);
  const { closeButtonRef, onBackdropMouseDown } = useModalDismiss(closeAll);

  // Ticks once a second only while there is a clock to draw -- a Mill run, or an aging vat -- same guard the vat's own sheet takes.
  const anythingTimed = machines.some((machine) => machine.status === "working") || vat?.status === "aging";
  useEffect(() => {
    if (!anythingTimed) return;
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [anythingTimed]);

  const nowDate = new Date(now);
  const due = workDue(machines, now);
  // Only what the player holds.
  const shelfItems = STACKACRES_WORKSHOP_SHELF_ITEMS.filter((item) => inventoryQuantity(inventory, item) > 0);

  /** Runs one of the handed-down promises and answers in this sheet's own
   *  note -- the page's banner sits behind the scrim. */
  const run = useCallback(
    async (request: () => Promise<WorkshopActionResult>, said: (result: Extract<WorkshopActionResult, { ok: true }>) => string | null) => {
      try {
        const result = await request();
        if (!result.ok) {
          setNote({ tone: "refused", text: result.message });
          return;
        }
        const text = said(result);
        setNote(text ? { tone: "paid", text } : null);
      } catch {
        setNote({ tone: "refused", text: "That did not go through." });
      }
    },
    [],
  );

  const handlePlace = useCallback(
    (kind: MachineKind) => run(() => onPlaceMachine(kind), () => `${MACHINE_CATALOGUE[kind].label} built.`),
    [run, onPlaceMachine],
  );
  const handleProcess = useCallback(
    (recipe: RecipeId, batches = 1) =>
      run(
        () => onProcess(recipe, batches),
        (result) => {
          const produced = result.processed?.produced;
          if (produced) return `Made ${machineItemLabel(produced.item, produced.quantity)}.`;
          return batches > 1
            ? `${batches} batches of ${RECIPE_CATALOGUE[recipe].label} are on. Come back for them.`
            : `${RECIPE_CATALOGUE[recipe].label} is on. Come back for it.`;
        },
      ),
    [run, onProcess],
  );
  const handleWork = useCallback(
    () => run(onWork, (result) => (result.work ? workNote(result.work) ?? "Nothing was ready yet." : null)),
    [run, onWork],
  );

  const handleUpgradeAxe = useCallback(
    (pay: AxePayment) =>
      run(
        () => onUpgradeAxe(pay),
        () => `Your ${AXE_LEVEL_DEFS[nextAxeLevel(axe) ?? axe].label} is ready.`,
      ),
    [run, onUpgradeAxe, axe],
  );

  // The automatic pass: once, the moment something falls due, and then not
  // again for AUTO_WORK_BACKOFF_MS however the clocks disagree. The farm's
  // own in-flight set already drops a press that lands while one is out.
  const lastAutoWork = useRef(0);
  useEffect(() => {
    if (!due) return;
    if (now - lastAutoWork.current < AUTO_WORK_BACKOFF_MS) return;
    lastAutoWork.current = now;
    void handleWork();
  }, [due, now, handleWork]);

  return (
    <div
      className="sa-sheet-scrim"
      role="presentation"
      onMouseDown={contain(onBackdropMouseDown)}
      onPointerDown={contain()}
      onPointerUp={contain()}
      onPointerMove={contain()}
      onTouchStart={contain()}
      onTouchMove={contain()}
      onClick={contain()}
      onWheel={contain()}
    >
      <section
        className="sa-sheet sa-workshop"
        role="dialog"
        aria-modal="true"
        aria-labelledby="sa-workshop-title"
        onPointerDown={contain()}
        onPointerUp={contain()}
        onClick={contain()}
      >
        <header className="sa-sheet-head">
          <div>
            <p className="sa-clear-kicker">
              <Cog size={13} aria-hidden="true" /> Processing
            </p>
            <h2 id="sa-workshop-title">The Workshop</h2>
          </div>
          <button ref={closeButtonRef} type="button" className="sa-sheet-close" onClick={contain(closeAll)}>
            Done
          </button>
        </header>

        <p className="sa-sheet-note">
          Turn what your farm grows into other goods. Everything here sells in town, to the person who
          buys it.
        </p>

        {note && (
          <p className={clsx("sa-contracts-note", `is-${note.tone}`)} role={note.tone === "refused" ? "alert" : "status"}>
            {note.text}
          </p>
        )}

        <div className="sa-workshop-body">
          <div className="sa-workshop-col">
            <p className="sa-group-label">Your goods</p>
            {shelfItems.length === 0 ? (
              <p className="sa-workshop-empty">
                Nothing yet. Wheat from your beds, and Eggs and Milk from your animals, show up here.
              </p>
            ) : (
              <ul className="sa-workshop-shelf">
                {shelfItems.map((item) => {
                  const quantity = inventoryQuantity(inventory, item);
                  return (
                    <li key={item}>
                      <StackAcresIcon name={icon(item)} size={20} />
                      <span className="sa-workshop-shelf-copy">
                        <span className="sa-workshop-shelf-name">{machineItemLabel(item, quantity)}</span>
                        <span className="sa-workshop-shelf-purpose">{machineItemPurpose(item)}</span>
                        <span className="sa-workshop-shelf-purpose">{whoBuysLine(item)}</span>
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}

            <p className="sa-group-label">Your axe</p>
            <AxeCard
              axe={axe}
              inventory={inventory}
              gold={unlimitedGold ? Number.POSITIVE_INFINITY : goldBalance}
              pending={isPending("upgrade-axe")}
              onUpgrade={(pay) => void handleUpgradeAxe(pay)}
            />
          </div>

          <div className="sa-workshop-col">
            <p className="sa-group-label">Machines</p>
            <div className="sa-stock-cards sa-workshop-machines">
              {visibleMachineKinds.map((kind) => {
                const def = MACHINE_CATALOGUE[kind];
                const machine = machineOfKind(machines, kind);
                const recipes = recipesForMachine(kind);
                const placeIntent = `place-machine:${kind}`;
                const job = MACHINE_JOB[kind];

                if (!machine) {
                  const cost = buildCost(kind, unlimitedGold ? Number.POSITIVE_INFINITY : goldBalance, inventory);
                  const short = buildShortfall(cost);
                  return (
                    <article key={kind} className="sa-stock-card sa-workshop-machine is-unbuilt">
                      <h3>{def.label}</h3>
                      {job && <p className="sa-workshop-job">{job}</p>}
                      {kind !== "vat" && kind !== "feed_silo" &&
                        recipes.map((recipe) => <RecipeLine key={recipe} recipe={recipe} inventory={inventory} />)}
                      {seedsOpenedLine(kind) && <p className="sa-stock-wanted">{seedsOpenedLine(kind)}</p>}
                      <BuildCostLines cost={cost} />
                      {short && <p className="sa-build-short">{short}</p>}
                      <button
                        type="button"
                        className="sa-cta"
                        disabled={isPending(placeIntent) || !cost.affordable}
                        onClick={contain(() => void handlePlace(kind))}
                      >
                        {cost.affordable ? (
                          <>Build · {costSummary(cost)}</>
                        ) : (
                          <>
                            <Lock size={14} aria-hidden="true" /> {costSummary(cost)} to build
                          </>
                        )}
                      </button>
                    </article>
                  );
                }

                if (kind === "feed_silo") {
                  const left = machine.autoFeedsLeft ?? FEED_SILO_DAILY_FEEDS;
                  return (
                    <article key={kind} className="sa-stock-card sa-workshop-machine">
                      <h3>{def.label}</h3>
                      <p className="sa-workshop-job">{SILO_LINE}</p>
                      <p className="sa-stock-yield">
                        {left} of {FEED_SILO_DAILY_FEEDS} auto-feeds left today
                      </p>
                    </article>
                  );
                }

                if (kind === "vat") {
                  const status =
                    !vat || vat.status === "empty"
                      ? "Empty"
                      : vat.status === "aging"
                        ? vat.nextTier && vat.msUntilNextTier !== null
                          ? `Aging · ${formatCountdown(Math.max(0, Date.parse(vat.manifest!.sealedAt) + vat.nextTier.durationMs - now))} until ${vat.nextTier.label}`
                          : "Aging"
                        : `${vat.currentTier?.label ?? "Aged"} · ${vat.collectibleGoldValue.toLocaleString()} Gold`;
                  return (
                    <article
                      key={kind}
                      className={clsx("sa-stock-card sa-workshop-machine", {
                        "is-working": vat?.status === "aging",
                        "is-done": vat?.status === "collectible",
                      })}
                    >
                      <h3>{def.label}</h3>
                      {job && <p className="sa-workshop-job">{job}</p>}
                      <p className="sa-stock-yield">{status}</p>
                      <button type="button" className="sa-cta" onClick={contain(onOpenVat)}>
                        {vat?.status === "collectible" ? (
                          <>
                            <Coins size={16} aria-hidden="true" /> Open the vat
                          </>
                        ) : (
                          "Open the vat"
                        )}
                      </button>
                    </article>
                  );
                }

                const done = isMachineDone(machine, nowDate);
                const progress = machineProgress(machine, nowDate);
                const running = machine.status === "working" && !done;
                return (
                  <article
                    key={kind}
                    className={clsx("sa-stock-card sa-workshop-machine", { "is-working": running, "is-done": done })}
                  >
                    <h3>{def.label}</h3>
                    {job && <p className="sa-workshop-job">{job}</p>}
                    {!done && !running && recipes.length === 0 && <p className="sa-stock-terms">Idle</p>}
                    {done && machine.recipeId && (
                      <p className="sa-stock-yield">
                        {machineItemLabel(RECIPE_CATALOGUE[machine.recipeId].output.item, machine.unitsProcessing)}
                        <span> ready</span>
                      </p>
                    )}
                    {running && machine.readyAt && (
                      <>
                        <p className="sa-stock-yield">
                          <span>Running · </span>
                          {formatCountdown(Date.parse(machine.readyAt) - now)}
                        </p>
                        <span className="sa-contract-bar" aria-hidden="true">
                          <span style={{ transform: `scaleX(${progress ?? 0})` }} />
                        </span>
                      </>
                    )}
                    {done ? (
                      <button type="button" className="sa-cta" disabled={isPending("work")} onClick={contain(() => void handleWork())}>
                        Collect
                      </button>
                    ) : running ? (
                      <button type="button" className="sa-cta" disabled>
                        Running
                      </button>
                    ) : (
                      // One recipe block per thing this machine makes -- the
                      // Dairy has two (Cheese, Cake), everything else has one.
                      recipes.map((recipe) => {
                        const missing = shortfalls(recipe, inventory);
                        const output = RECIPE_CATALOGUE[recipe].output;
                        // The whole stack the pantry can feed, started in one tap.
                        const batches = Math.max(1, batchesAvailable(recipe, (item) => inventoryQuantity(inventory, item)));
                        const sources = [
                          ...new Set(missing.map((entry) => ITEM_SOURCE[entry.item]).filter((v): v is string => !!v)),
                        ];
                        return (
                          <div key={recipe} className="sa-workshop-recipe-block">
                            <RecipeLine recipe={recipe} inventory={inventory} />
                            <button
                              type="button"
                              className="sa-cta"
                              disabled={isPending(`process:${recipe}`) || missing.length > 0}
                              onClick={contain(() => void handleProcess(recipe, batches))}
                            >
                              {missing.length === 0
                                ? `${RECIPE_VERB[recipe]} ${machineItemLabel(output.item, output.quantity * batches)}`
                                : `Need ${missing
                                    .map((entry) => `${entry.short} more ${machineItemNoun(entry.item, entry.short)}`)
                                    .join(" + ")}`}
                            </button>
                            {missing.length === 0 && batches > 1 && (
                              <button
                                type="button"
                                className="sa-cta"
                                disabled={isPending(`process:${recipe}`)}
                                onClick={contain(() => void handleProcess(recipe, 1))}
                              >
                                {RECIPE_VERB[recipe]} just {machineItemLabel(output.item, output.quantity)}
                              </button>
                            )}
                            {sources.length > 0 && (
                              <p className="sa-workshop-source">Get it from {sources.join(" and ")}.</p>
                            )}
                          </div>
                        );
                      })
                    )}
                  </article>
                );
              })}
            </div>
            {hiddenMachineKindCount > 0 && (
              <button
                type="button"
                className="sa-cta sa-workshop-more"
                onClick={contain(() => setShowMoreMachines(true))}
              >
                More machines ({hiddenMachineKindCount})
              </button>
            )}

            <p className="sa-group-label">The Greenhouse</p>
            <GreenhouseCard
              inventory={inventory}
              gold={unlimitedGold ? Number.POSITIVE_INFINITY : goldBalance}
              greenhouse={greenhouse}
              onRaise={onRaiseGreenhouse}
            />
          </div>
        </div>
      </section>
    </div>
  );
}
