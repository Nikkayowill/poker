/**
 * The Journal: the one place that answers "what now, and why does it matter".
 *
 * StackAcres had five surfaces that each claimed to say what to do next --
 * the chapter chip (./chapters.ts), a locked shop row (./shop-locks.ts), a
 * locked seed (./seed-unlocks.ts), a traveler's bubble (./story/) and the
 * Town Board (./contracts.ts) -- and no way to tell which of them mattered.
 * Worse, only the first of those was ever on screen without walking
 * somewhere, and it names buildings alone, so the whole expansion half of
 * the progression model (Standing, the five milestone flags, who arrives
 * when) was computed on the server, shipped in `StackAcresView.story.level`,
 * and rendered nowhere at all.
 *
 * Three blocks, which is the whole design:
 *
 *   now     one reactive line. Ray notices what the farm is doing rather
 *           than issuing an errand -- the difference Kayo asked for on
 *           2026-09-21. Everything that finished while the player was away
 *           (jars, a vat batch, hungry animals, a fillable order) sorts
 *           above everything that is merely a good idea, so the top line
 *           doubles as the return-loop signal the farm never had.
 *   farm    the production track: the chapters, what each building costs,
 *           where it goes up and what it opens.
 *   reach   the expansion track: Standing, the five flags, and who the next
 *           one brings.
 *
 * PURE, AND DERIVED FROM THE SNAPSHOT THE SERVER ALREADY SENDS. Nothing here
 * is stored, nothing here is authoritative, and nothing here moves Gold. It
 * reads exactly the atoms the optimistic layer already patches
 * (./optimistic-actions.ts), so a journal line reflects a tap at the same
 * instant the world does and there is no second source of truth to drift.
 */

import type { CommunitySupply } from "./institutions";
import type { RevivalStages } from "./revival";
import { CHAPTERS, chapterGoalCue, isChapterDone, type ChapterGoal, type GoalCue } from "./chapters";
import type { FarmBoardLine, FarmBoardView } from "./farm-board";
import { buildCost, buildPlace, costLines, costSummary, type BuildCost, type BuildLine, type BuildPlace } from "./build-cost";
import { STACKACRES_CATALOGUE, isLivestock, isMarketLivestock, type SeedStock } from "./catalogue";
import { SEED_SELLER_WHERE } from "./seed-seller";
import { canFulfillContract, type StackAcresContractRow } from "./contracts";
import { STACKACRES_TOOL_TIERS, STACKACRES_TOOL_TIER_DEFS } from "./equipment";
import { inventoryQuantity, type StackAcresInventory } from "./inventory";
import { RECIPE_CATALOGUE } from "./recipes";
import { machineItemLabel } from "./machine-items";
import { clockLabel } from "./clock";
import { BUS_LEAVES_HOUR, type BusPhase, type StackAcresSupplyBusView } from "./supply-bus";
import type { MachineKind, StackAcresMachineSnapshot } from "./machines";
import { buildingCues, finishedRunCount, roomHasMachines } from "./building-cues";
import { FEED_SILO_DAILY_FEEDS } from "./feed-silo";
import { seedsOpenedLine } from "./seed-unlocks";
import type { AcrePrice } from "./acres";
import { stackacresStockPrice } from "./market";
import {
  STACKACRES_QUEST_FLAGS,
  STACKACRES_QUEST_LABELS,
  nextReachableStackAcresMilestone,
  stackacresMilestone,
  stackacresQuestFlags,
  type StackAcresQuestFlag,
  type StackAcresShopProgress,
} from "./shop-locks";
import { CELLAR_CAPACITY, type VatContainer } from "./aging";
import type { StackAcresUnitSnapshot } from "./units";
import type { StackAcresStoryView } from "./story/state";
import { STORY_MAX_LEVEL, storyLevel } from "./story/unlocks";
import { TRAVELER_CATALOGUE, TRAVELER_IDS, type TravelerId } from "./story/travelers";
import { SKILL_IDS, skillProgress, type SkillProgress, type SkillXp } from "./skills";
import { MARKET_PRICE, goldLabel, ownerVisit, tillShareLabel } from "./market-deal";

/* ------------------------------------------------------------------ */
/* The one line                                                        */
/* ------------------------------------------------------------------ */

/**
 * Why the top line is saying what it is saying, in priority order. The enum
 * IS the ladder: `CUE_ORDER` below is read off it, so adding a cue means
 * deciding where it sits rather than remembering to update a second list.
 */
export type JournalCueKind =
  /** An animal is going hungry. A loss if ignored, so it outranks everything. */
  | "hungry"
  /** Something finished while the player was away and is waiting to be taken. */
  | "collect"
  /** The open town order can be filled right now. */
  | "contract"
  /** The supply bus is at the market square and still wants something. */
  | "bus"
  /** A hog or steer is ready to sell at Hank's sale barn. */
  | "ship"
  /** The supply bus comes soon and the barn is short of what it will want. */
  | "bus-soon"
  /** Crops are standing ready in the beds. */
  | "harvest"
  /** Beds have gone dry, so nothing in them is growing. */
  | "water"
  /** Seed in the barn and nothing planted: Ray's pouch, ready to go in the ground. */
  | "sow"
  /** Nothing planted and no seed left: Cora sells it at the city market. */
  | "seeds"
  /** The buildings are up and the chapter's food has not been made yet. */
  | "make"
  /** The next building is affordable. */
  | "build"
  /** The next building is short of something, and we know where it comes from. */
  | "gather"
  /** A traveler is waiting to be met, or has a quest ready to turn in. */
  | "caller"
  /** Nothing is pressing, so point at the next milestone. */
  | "reach"
  /** Nothing at all. A brand new farm, or a finished one. */
  | "idle";

const CUE_ORDER: readonly JournalCueKind[] = [
  "hungry",
  "bus",
  "collect",
  "contract",
  "ship",
  "harvest",
  "water",
  "sow",
  "seeds",
  // Above the farm's own next building. Ray, Pierre and Ivy are how the game teaches itself: a person
  // waiting to be met, or holding a finished quest, is worth more than another line about Wood. Only a
  // traveler who is waiting or ready lands here; a quest still in progress never outranks the building
  // it may depend on. Their lines stay optional (./story/quests.ts), and the Journal sheet still lists
  // every building the farm needs.
  "caller",
  "make",
  "build",
  "gather",
  // A bus a day off is a reminder, not an order: it never pushes the farm's own next step off the top.
  "bus-soon",
  "reach",
  "idle",
];

export interface JournalCue {
  readonly kind: JournalCueKind;
  /** Ray's voice, one or two sentences. Never an instruction the farm cannot take. */
  readonly line: string;
  /** The first sentence alone, for the chip. The chip is one line of nowrap
   *  text at phone width, and a line that ellipsises mid-word loses exactly
   *  the half that says what to do. The sheet shows `line` in full. */
  readonly short: string;
  /** A short place chip, or null when the line needs no direction. */
  readonly where: string | null;
}

/** A cue, with its chip form worked out. Every push below goes through this. */
function cue(kind: JournalCueKind, line: string, where: string | null = null): JournalCue {
  const stop = line.indexOf(". ");
  return { kind, line, short: stop === -1 ? line : line.slice(0, stop + 1), where };
}

/* ------------------------------------------------------------------ */
/* The two tracks                                                      */
/* ------------------------------------------------------------------ */

export interface JournalStep extends BuildCost {
  readonly built: boolean;
  /** "Opens Potato, Carrot and Onion seeds", or null. */
  readonly opens: string | null;
}

export interface JournalChapter {
  readonly number: number;
  readonly title: string;
  readonly blurb: string;
  readonly done: boolean;
  readonly current: boolean;
  readonly steps: readonly JournalStep[];
  /** What to do next once the buildings are up but the food isn't made. Null otherwise. */
  readonly goal: GoalCue | null;
}

export interface JournalReachStep {
  readonly flag: StackAcresQuestFlag;
  /** The imperative label the shop and the traveler bubbles already use. */
  readonly label: string;
  readonly done: boolean;
  /** "300 Gold + 15 Wood + 5 Stone" for a flag that is bought, else null.
   *  A rung a player is told to reach without the price is not a goal. */
  readonly cost: string | null;
  /** What that price asks for, line by line, against what the farm holds.
   *  Empty when the flag is not bought. */
  readonly lines: readonly BuildLine[];
  /** Travelers who arrive on this flag by name, rather than on a count. */
  readonly brings: readonly string[];
}

export interface JournalCaller {
  readonly traveler: TravelerId;
  readonly name: string;
  /** Waiting to be met, holding a quest, or holding a finished one. */
  readonly state: "waiting" | "working" | "ready";
  /** The quest title while one is open. Null before they have been met. */
  readonly detail: string | null;
}

/**
 * One capacity that fills while the player is away, and how full it is.
 *
 * THE RETURN LOOP, MADE READABLE. The farm already banks kitchen batches,
 * ages jars, regrows trees and lets animals get hungry between sittings, and
 * every one of those was legible only by opening its own panel. A player who
 * cannot see a meter filling has no reason to come back to it.
 */
export interface JournalWaiting {
  readonly key: string;
  readonly label: string;
  /** One short phrase: "9 of 12 jars", "3 of 4 ready to chop". */
  readonly detail: string;
  /** 0..1, for a meter. Null for a row that is a count rather than a fill. */
  readonly fill: number | null;
  /** True when there is something to collect or tend right now. */
  readonly ready: boolean;
}

export interface JournalView {
  readonly now: JournalCue;
  /** Capacities that fill while the player is away. Empty on a farm with
   *  nothing to come back to. */
  readonly waiting: readonly JournalWaiting[];
  readonly newFarm: boolean;
  /** The production track. */
  readonly chapters: readonly JournalChapter[];
  /** The chapter the chip names, or null once all six are done. */
  readonly currentChapter: JournalChapter | null;
  /** 0..1 on the next building, for the chip's bar. 1 when there is none. */
  readonly readiness: number;
  /** Standing, as the travelers count it: 1 on a fresh farm, 6 at the top. */
  readonly standing: number;
  readonly standingMax: number;
  readonly reach: readonly JournalReachStep[];
  /** What earning any one more flag opens, whichever flag it turns out to be. */
  readonly nextMilestoneOpens: readonly string[];
  readonly callers: readonly JournalCaller[];
  /** Today's and this week's Farm Board lines, in board order, exactly as
   *  the server counted them. Empty when there is no board to show -- a
   *  farm read that could not reach one, or a snapshot that has not landed.
   *  The board belongs here rather than on its own panel: the Journal is
   *  already the one place that answers "what now", and a sixth competing
   *  surface is the problem this file's own header exists about. */
  readonly board: readonly FarmBoardLine[];
  /** The supply bus: where it is in its calendar and what it wants. Null before the first snapshot. */
  readonly bus: JournalBus | null;
  /** The road to owning the Market, or what is left owed on it. Null before a snapshot, and once it is paid for. */
  readonly market: JournalMarket | null;
  /** Each skill, its level and how far it is to the next. */
  readonly skills: readonly SkillProgress[];
  /** What the farm has sent the shelter and the grocery. Null until something has been delivered. */
  readonly community: CommunitySupply | null;
  /** The four institutions and their stages, shown once the farm has delivered anything or repaired a stage. */
  readonly revival: RevivalStages | null;
}

/** One line of the road to the Market. */
export interface JournalMarketStep {
  readonly text: string;
  readonly done: boolean;
}

export interface JournalMarket {
  /** Still saving up and buying, or paying a loan off. */
  readonly kind: "road" | "loan";
  readonly title: string;
  readonly gold: number;
  /** What it costs, or what is owed. */
  readonly target: number;
  /** 0..1 for the bar. */
  readonly fill: number;
  readonly steps: readonly JournalMarketStep[];
}

/** The road to the Market as the Objectives sheet shows it (lib/stackacres/market-deal.ts). */
export function journalMarket(input: JournalInput): JournalMarket | null {
  const market = input.market;
  if (!market) return null;
  if (market.owned) {
    if (market.loanOwed <= 0) return null;
    return {
      kind: "loan",
      title: "Pay off the Market",
      gold: 0,
      target: market.loanOwed,
      fill: 0,
      steps: [
        { text: `${tillShareLabel()} of every till you empty goes to the loan. The rest is yours.`, done: false },
        { text: "Pay more from the manager's desk any time you like.", done: false },
      ],
    };
  }
  const visit = ownerVisit(market.day, market.hour);
  const enough = input.gold >= MARKET_PRICE;
  return {
    kind: "road",
    title: "Buy the Market",
    gold: input.gold,
    target: MARKET_PRICE,
    fill: Math.min(1, Math.max(0, input.gold / MARKET_PRICE)),
    steps: [
      { text: "Grow crops and sell them at the grain elevator, general store and sale barn in town.", done: enough },
      { text: `Save ${goldLabel(MARKET_PRICE)}, or enough to put something down on a loan.`, done: enough },
      {
        text: visit.here
          ? "Mr. Marlowe is at the Market now. Go in and talk to him."
          : visit.inDays === 0
            ? "Mr. Marlowe comes by the Market later today, mid-morning to mid-afternoon."
            : `Mr. Marlowe is next at the Market in ${visit.inDays} ${visit.inDays === 1 ? "day" : "days"}. He's there twice a week.`,
        done: false,
      },
    ],
  };
}

/** The supply bus as the Journal reads it: the server's view, where it is in its calendar and the game hour. */
export interface JournalBus {
  readonly view: StackAcresSupplyBusView;
  readonly phase: BusPhase;
  readonly hour: number;
}

export interface JournalInput {
  readonly gold: number;
  /** Units delivered to the shelter and the grocery, off the last snapshot. Left out before one lands. */
  readonly community?: CommunitySupply;
  /** How far each Town Revival institution has been repaired, off the last snapshot. */
  readonly revival?: RevivalStages;
  /** The Market: whether it is the player's, what is still owed on it, and the game day and hour. Left out
   *  before the first snapshot lands. */
  readonly market?: { readonly owned: boolean; readonly loanOwed: number; readonly day: number; readonly hour: number };
  readonly inventory: StackAcresInventory;
  readonly built: ReadonlySet<MachineKind>;
  /** The chapter foods made at least once, off the last snapshot. */
  readonly made: ReadonlySet<ChapterGoal>;
  readonly units: readonly StackAcresUnitSnapshot[];
  readonly contract: StackAcresContractRow | null;
  readonly vat: VatContainer | null;
  readonly cellar: VatContainer | null;
  /** Null until the first snapshot lands. The journal still renders. */
  readonly story: StackAcresStoryView | null;
  readonly progress: StackAcresShopProgress;
  /** Everything that refills on its own, for the "waiting" block. Required
   *  rather than defaulted: a silently-empty list would read as "nothing is
   *  waiting" on a farm that has plenty. */
  readonly machines: readonly StackAcresMachineSnapshot[];
  /** The clock the kitchen's bank is measured against. Passed rather than
   *  read here so the whole module stays a pure function of its input. */
  readonly nowMs: number;
  readonly woodNodes: readonly { readonly ready: boolean }[];
  readonly stoneNodes: readonly { readonly ready: boolean }[];
  readonly forageNodes: readonly { readonly ready: boolean }[];
  /** A farm on its first visit. Nobody has been away from it yet. */
  readonly newFarm?: boolean;
  /** Seed held and not yet planted, by crop. */
  readonly seedStock: SeedStock;
  /** Water left in the can. Left out, the can counts as full. */
  readonly water?: number;
  /** The board off the last snapshot, or null before one has landed. Server
   *  truth, passed in rather than derived, the same posture `story` above
   *  takes -- nothing here can work out what today's draw was. */
  readonly farmBoard: FarmBoardView | null;
  /** The next acre's price off the last snapshot. Breaking ground in the
   *  Crop Fields needs a bought acre, so this is that milestone's price.
   *  Null or left out when the farm owns every acre. */
  readonly acrePrice?: AcrePrice | null;
  /** The supply bus, when a snapshot has landed. Left out, the Journal says nothing about it. */
  readonly bus?: JournalBus | null;
  /** XP in each skill off the last snapshot. Left out, every skill reads level 0. */
  readonly skills?: SkillXp;
}

/* ------------------------------------------------------------------ */
/* The production track                                                */
/* ------------------------------------------------------------------ */

function journalChapters(input: JournalInput): JournalChapter[] {
  let currentFound = false;
  return CHAPTERS.map((chapter) => {
    const steps = chapter.steps.map((kind) => ({
      ...buildCost(kind, input.gold, input.inventory),
      built: input.built.has(kind),
      opens: seedsOpenedLine(kind),
    }));
    const done = isChapterDone(chapter, input.built, input.made);
    const goal = !done && chapter.makes && steps.every((step) => step.built) ? chapterGoalCue(chapter.makes, input.inventory, input.machines) : null;
    const current = !done && !currentFound;
    if (current) currentFound = true;
    return { number: chapter.number, title: chapter.title, blurb: chapter.blurb, done, current, steps, goal };
  });
}

/** The first building still to build in the current chapter, or null. */
function nextBuilding(chapters: readonly JournalChapter[]): JournalStep | null {
  const current = chapters.find((chapter) => chapter.current);
  return current?.steps.find((step) => !step.built) ?? null;
}

/**
 * How close the next building is, as the worst of its lines. A building with
 * Gold and Wood is only as ready as whichever is furthest behind, which is
 * what the chip's bar has to show or it reads as nearly-done on a farm with
 * the Gold and none of the Wood.
 */
function buildReadiness(step: JournalStep | null): number {
  if (!step) return 1;
  return step.lines.reduce(
    (worst, line) => Math.min(worst, line.need === 0 ? 1 : Math.min(1, line.have / line.need)),
    1,
  );
}

/* ------------------------------------------------------------------ */
/* The expansion track                                                 */
/* ------------------------------------------------------------------ */

/** Travelers whose arrival is pinned to one named flag rather than a count. */
function travelersOnFlag(flag: StackAcresQuestFlag): string[] {
  return TRAVELER_IDS.filter((id) => {
    const unlock = TRAVELER_CATALOGUE[id].unlock;
    return unlock.kind === "flag" && unlock.flag === flag;
  }).map((id) => TRAVELER_CATALOGUE[id].name);
}

/**
 * What one more flag opens, whatever that flag turns out to be.
 *
 * Milestone unlocks count flags in any order (see `stackacresMilestone`'s own
 * header on why the count is not a leading run), so "who arrives next" cannot
 * be pinned to a particular flag -- only to the count going up by one. The
 * flag-specific arrivals live on their own rung instead, in `reach`.
 */
function opensAtMilestone(count: number): string[] {
  const opens: string[] = [];
  for (const id of TRAVELER_IDS) {
    const unlock = TRAVELER_CATALOGUE[id].unlock;
    if (unlock.kind === "milestone" && unlock.count === count) opens.push(TRAVELER_CATALOGUE[id].name);
  }
  for (const tier of STACKACRES_TOOL_TIERS) {
    const def = STACKACRES_TOOL_TIER_DEFS[tier];
    if (def.minimumMilestone === count) opens.push(`${def.label} on Ray's shelf`);
  }
  return opens;
}

/** What a flag costs to earn, or no lines when it is an act rather than a
 *  purchase. The Crop Fields need a bought acre, and the Fold and the Cattle
 *  Pasture open with the first sheep or cow. */
function reachLines(flag: StackAcresQuestFlag, input: JournalInput): BuildLine[] {
  switch (flag) {
    case "crop_fields_unlocked": {
      const price = input.acrePrice;
      if (!price) return [];
      const materials = [
        { item: "wood", quantity: price.wood },
        { item: "stone", quantity: price.stone },
      ] as const;
      return costLines(price.gold, materials, input.gold, input.inventory);
    }
    case "cleared_wallow":
      return costLines(stackacresStockPrice("pig"), [], input.gold, input.inventory);
    case "cleared_oxfields":
      return costLines(stackacresStockPrice("cattle"), [], input.gold, input.inventory);
    default:
      return [];
  }
}

function journalReach(input: JournalInput): JournalReachStep[] {
  const earned = stackacresQuestFlags(input.progress);
  return STACKACRES_QUEST_FLAGS.map((flag) => {
    const lines = reachLines(flag, input);
    return {
      flag,
      label: STACKACRES_QUEST_LABELS[flag],
      done: earned.has(flag),
      cost: lines.length > 0 ? costSummary({ lines }) : null,
      lines,
      brings: travelersOnFlag(flag),
    };
  });
}

function journalCallers(story: StackAcresStoryView | null): JournalCaller[] {
  if (!story) return [];
  const callers: JournalCaller[] = [];
  for (const id of TRAVELER_IDS) {
    const traveler = story.travelers[id];
    if (!traveler.unlocked || traveler.done) continue;
    const name = TRAVELER_CATALOGUE[id].name;
    if (!traveler.met) {
      callers.push({ traveler: id, name, state: "waiting", detail: null });
      continue;
    }
    if (traveler.quest === null) continue;
    callers.push({
      traveler: id,
      name,
      state: traveler.ready ? "ready" : "working",
      detail: traveler.quest.title,
    });
  }
  return callers;
}

/* ------------------------------------------------------------------ */
/* What filled up while you were away                                  */
/* ------------------------------------------------------------------ */

const readyCount = (nodes: readonly { readonly ready: boolean }[]) =>
  nodes.filter((node) => node.ready).length;

function journalWaiting(input: JournalInput): JournalWaiting[] {
  const rows: JournalWaiting[] = [];

  // The Cellar and the Vat take no new batches, so each shows only while an
  // old one is still inside to collect.
  if (input.cellar?.manifest) {
    const jars = input.cellar.manifest.quantity;
    rows.push({
      key: "cellar",
      label: "The cellar",
      detail:
        input.cellar.status === "collectible"
          ? `${jars} jars, ready to open`
          : jars > 0
            ? `${jars} of ${CELLAR_CAPACITY} jars aging`
            : "Empty",
      fill: jars / CELLAR_CAPACITY,
      ready: input.cellar.status === "collectible",
    });
  }

  if (input.vat?.manifest) {
    rows.push({
      key: "vat",
      label: "The vat",
      detail:
        input.vat.status === "collectible"
          ? `Ready at ${input.vat.currentTier?.label ?? "full strength"}`
          : input.vat.status === "aging"
            ? `Aging${input.vat.nextTier ? ` toward ${input.vat.nextTier.label}` : ""}`
            : "Empty",
      fill: null,
      ready: input.vat.status === "collectible",
    });
  }

  // The machines in each room, as one row per room rather than one per
  // machine: what the player wants back for is "is there anything in there",
  // and the room's own sheet lists the rest.
  for (const [place, label] of [["Workshop", "The Workshop"], ["House", "The kitchen"]] as const) {
    if (!roomHasMachines(input.machines, place)) continue;
    const finished = finishedRunCount(input.machines, place, input.nowMs);
    const running = input.machines.filter(
      (machine) => buildPlace(machine.kind) === place && machine.status === "working",
    ).length;
    rows.push({
      key: `runs-${place}`,
      label,
      detail:
        finished > 0
          ? `${finished} finished, waiting to be taken`
          : running > 0
            ? `${running} still running`
            : "Nothing on",
      fill: null,
      ready: finished > 0,
    });
  }

  const silo = input.machines.find((machine) => machine.kind === "feed_silo");
  if (silo && silo.autoFeedsLeft !== null) {
    rows.push({
      key: "feed_silo",
      label: "The Feed Silo",
      detail: `${silo.autoFeedsLeft} of ${FEED_SILO_DAILY_FEEDS} feeds left today`,
      fill: silo.autoFeedsLeft / FEED_SILO_DAILY_FEEDS,
      ready: false,
    });
  }

  const gatherables: [string, string, readonly { readonly ready: boolean }[]][] = [
    ["trees", "The trees", input.woodNodes],
    ["bushes", "The bushes", input.forageNodes],
  ];
  for (const [key, label, nodes] of gatherables) {
    if (nodes.length === 0) continue;
    const ready = readyCount(nodes);
    rows.push({
      key,
      label,
      detail: `${ready} of ${nodes.length} ready`,
      fill: ready / nodes.length,
      ready: ready > 0,
    });
  }

  const animals = input.units.filter((unit) => isLivestock(unit.stock));
  if (animals.length > 0) {
    const hungry = animals.filter((unit) => unit.state === "hungry").length;
    const ready = animals.filter((unit) => unit.state === "ready" && !isMarketLivestock(unit.stock)).length;
    const toSell = animals.filter((unit) => unit.state === "ready" && isMarketLivestock(unit.stock)).length;
    rows.push({
      key: "animals",
      label: "The pens",
      detail:
        hungry > 0
          ? `${hungry} hungry`
          : ready > 0
            ? `${ready} ready to collect`
            : toSell > 0
              ? `${toSell} ready to sell`
              : `${animals.length} coming along`,
      fill: null,
      ready: hungry > 0 || ready > 0 || toSell > 0,
    });
  }

  return rows;
}

/* ------------------------------------------------------------------ */
/* The one line, worked out                                            */
/* ------------------------------------------------------------------ */

/** "a", "a and b", "a, b and c". */
function listOf(parts: readonly string[]): string {
  return parts.length <= 1 ? (parts[0] ?? "") : `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}`;
}

/** Every cue the farm could truthfully show right now, unsorted. */
function candidateCues(input: JournalInput, chapters: readonly JournalChapter[]): JournalCue[] {
  const cues: JournalCue[] = [];

  const hungry = input.units.filter((unit) => unit.state === "hungry" && isLivestock(unit.stock));
  if (hungry.length > 0) {
    const kinds = [...new Set(hungry.map((unit) => STACKACRES_CATALOGUE[unit.stock].label))];
    cues.push(cue("hungry", `${kinds.join(" and ")} need feeding before they go off their cycle.`, "The pens"));
  }

  // Everything that finished behind a door, in the same words as the badge
  // hanging over that door (./building-cues.ts).
  for (const waiting of buildingCues(input)) cues.push(cue("collect", waiting.line, waiting.where));

  const bus = input.bus;
  if (bus && bus.phase.kind === "here" && !bus.view.full) {
    const wants = bus.view.lines.filter((line) => line.loaded < line.need).map((line) => machineItemLabel(line.item, line.need - line.loaded));
    cues.push(cue("bus", `The supply bus is at the market square until ${clockLabel(BUS_LEAVES_HOUR)}. It still wants ${listOf(wants)}.`, "Town Square"));
  }
  if (bus && bus.phase.kind !== "here" && !(bus.phase.kind === "coming" && bus.phase.daysAway > 1)) {
    const short = bus.view.lines.filter((line) => line.held < line.need);
    if (short.length > 0) {
      const when = bus.phase.kind === "due" ? "this morning" : "tomorrow morning";
      cues.push(cue("bus-soon", `The supply bus comes ${when} for ${listOf(bus.view.lines.map((line) => machineItemLabel(line.item, line.need)))}. The barn is short.`));
    }
  }

  const contract = input.contract;
  if (contract && canFulfillContract(inventoryQuantity(input.inventory, contract.item), contract)) {
    cues.push(
      cue("contract", `You've got the ${machineItemLabel(contract.item, contract.quantity)} the town asked for.`, "Town Board"),
    );
  }

  // Hogs and steers are not brought in. They go to the sale barn in town.
  const toSell = input.units.filter((unit) => unit.state === "ready" && isMarketLivestock(unit.stock));
  if (toSell.length > 0) {
    const kinds = [...new Set(toSell.map((unit) => STACKACRES_CATALOGUE[unit.stock].label.toLowerCase()))];
    const what = toSell.length === 1 ? `Your ${kinds[0]} is` : `Your ${kinds.join("s and ")}s are`;
    cues.push(cue("ship", `${what} ready to sell. Take ${toSell.length === 1 ? "it" : "them"} to the sale barn in town.`, "Town Square"));
  }

  const ready = input.units.filter((unit) => unit.state === "ready" && !isMarketLivestock(unit.stock)).length;
  if (ready > 0) {
    cues.push(
      cue("harvest", ready === 1 ? "Something out there is ready to bring in." : `${ready} things are ready to bring in.`),
    );
  }

  const dry = input.units.filter((unit) => unit.state === "dry").length;
  if (dry > 0) {
    cues.push(
      input.water !== undefined && input.water < 1
        ? cue("water", "Your can is empty and a bed needs water. Fill the can at the well.", "The well")
        : cue("water", dry === 1 ? "A bed needs water. Nothing grows dry." : `${dry} beds need water. Nothing grows dry.`),
    );
  }

  // Nothing planted at all: the first thing to do is get a crop in the ground, and Ray's pouch (or Cora's
  // stall once it is used up) is where the seed comes from.
  const planted = input.units.some((unit) => !isLivestock(unit.stock));
  if (!planted) {
    const seedCount = Object.values(input.seedStock).reduce((sum, held) => sum + (held ?? 0), 0);
    // Wheat in the barn is work in hand (the Mill), so it is not "out of seed" until that is used up too.
    const wheatToMill = inventoryQuantity(input.inventory, "wheat") >= RECIPE_CATALOGUE.flour.inputs[0].quantity;
    if (seedCount > 0) {
      cues.push(cue("sow", "The empty bed is waiting. Your seed pouch, the hoe and the well should make a good first experiment."));
    } else if (!wheatToMill) {
      cues.push(cue("seeds", `You're out of seed. Cora sells it at ${SEED_SELLER_WHERE}.`, "Town Square"));
    }
  }

  const callers = journalCallers(input.story);
  const waiting = callers.find((caller) => caller.state === "ready") ?? callers.find((caller) => caller.state === "waiting");
  if (waiting) {
    cues.push(
      cue(
        "caller",
        waiting.state === "ready"
          ? `${waiting.name} is waiting on what you've already done.`
          : `${waiting.name} is about, and you've not spoken yet.`,
      ),
    );
  }

  const goal = chapters.find((chapter) => chapter.current)?.goal;
  if (goal) cues.push(cue("make", goal.line, goal.at ? buildCost(goal.at, input.gold, input.inventory).place : null));

  const step = nextBuilding(chapters);
  if (step) {
    if (step.affordable) {
      cues.push(cue("build", `You can put up the ${step.name} now.`, step.place));
    } else {
      // A short material leads, since it is gathered by hand. Gold is the first line.
      const short = step.lines.find((line, index) => index > 0 && !line.met && line.source !== null);
      const gold = step.lines[0];
      cues.push(
        short
          ? cue("gather", `The ${step.name} still wants ${short.need - short.have} more ${short.label}. ${short.source}.`)
          : cue(
              "gather",
              `The ${step.name} is ${(gold.need - gold.have).toLocaleString()} Gold away. ${gold.source}.`,
              step.place,
            ),
      );
    }
  }

  const next = nextReachableStackAcresMilestone(input.progress);
  if (next) {
    cues.push(cue("reach", `${STACKACRES_QUEST_LABELS[next]}, and the farm reaches further.`));
  }

  cues.push(cue("idle", "Nothing's waiting on you. Sow something and see who turns up."));
  return cues;
}

/** The highest-priority cue the farm can truthfully show. */
export function journalCue(input: JournalInput, chapters: readonly JournalChapter[]): JournalCue {
  const cues = candidateCues(input, chapters);
  for (const kind of CUE_ORDER) {
    const cue = cues.find((candidate) => candidate.kind === kind);
    if (cue) return cue;
  }
  // CUE_ORDER covers the union and `candidateCues` always pushes "idle", so
  // this is unreachable; it is a throw rather than a default line so a cue
  // kind added without a rung fails loudly in a test instead of silently
  // sorting last.
  throw new Error("no journal cue matched the priority ladder");
}

/* ------------------------------------------------------------------ */
/* The whole sheet                                                     */
/* ------------------------------------------------------------------ */

export function journalView(input: JournalInput): JournalView {
  const chapters = journalChapters(input);
  const step = nextBuilding(chapters);
  const milestone = stackacresMilestone(input.progress);
  return {
    now: journalCue(input, chapters),
    newFarm: input.newFarm === true,
    waiting: journalWaiting(input),
    chapters,
    currentChapter: chapters.find((chapter) => chapter.current) ?? null,
    readiness: buildReadiness(step),
    standing: storyLevel(input.progress),
    standingMax: STORY_MAX_LEVEL,
    reach: journalReach(input),
    nextMilestoneOpens: milestone >= STACKACRES_QUEST_FLAGS.length ? [] : opensAtMilestone(milestone + 1),
    callers: journalCallers(input.story),
    board: input.farmBoard?.lines ?? [],
    bus: input.bus ?? null,
    market: journalMarket(input),
    skills: SKILL_IDS.map((id) => skillProgress(id, input.skills?.[id] ?? 0)),
    community: input.community && input.community.shelter + input.community.grocery > 0 ? input.community : null,
    revival:
      input.revival && ((input.community && input.community.shelter + input.community.grocery > 0) || Object.values(input.revival).some((stage) => stage > 0))
        ? input.revival
        : null,
  };
}

/** What the chip shows above its bar. Null once every chapter is done. */
export function journalChapterLabel(view: JournalView): string | null {
  const chapter = view.currentChapter;
  return chapter ? `Chapter ${chapter.number} · ${chapter.title}` : null;
}

export type { BuildPlace };
