/**
 * The Journal: answers "what now, and why does it matter". Derived from the farm; it stores nothing and moves no
 * Gold. Anything that finished while the player was away sorts first.
 */

import { EMPIRE_BUILDINGS } from "./empire-buildings";
import type { CommunitySupply } from "./institutions";
import type { RevivalStages } from "./revival";
import { CHAPTERS, STEP_WHY, chapterGoalCue, isChapterDone, type ChapterGoal, type GoalCue } from "./chapters";
import { boardChangesLine, type FarmBoardLine, type FarmBoardView } from "./farm-board";
import { buildCost, buildPlace, costLines, costSummary, type BuildCost, type BuildLine } from "./build-cost";
import { isLivestock, isMarketLivestock, STACKACRES_CATALOGUE, STACKACRES_FEED, type SeedStock, type StackAcresCrop, stackacresStockNoun } from "./catalogue";
import { stackacresStockPrice } from "./market";
import { unitName } from "./barn";
import { FEED_SHORT, STRAW_SHORT, requiresBedding, shelfFeedFor } from "./feeding";
import { herdAwayLine } from "./herd-risk";
import { SEED_SELLER_WHERE } from "./seed-seller";
import { canFulfillContract, type StackAcresContractRow } from "./contracts";
import { STACKACRES_TOOL_TIERS, STACKACRES_TOOL_TIER_DEFS } from "./equipment";
import { inventoryQuantity, type StackAcresInventory } from "./inventory";
import { RECIPE_CATALOGUE } from "./recipes";
import { machineItemLabel } from "./machine-items";
import { canSleepAt, clockLabel } from "./clock";
import { earlyNight } from "./early-night";
import { firstDaysComplete, firstDaysDone, firstDaysTip, sellBeforeNight, type FirstDaysState } from "./first-days";
import { marketDirections, type MarketProgress } from "./town-trade";
import { TOWN_BUYERS, townBuyerFor } from "./town-buyers";
import { BUS_LEAVES_HOUR, TRUCK_WHERE, type BusPhase, type StackAcresSupplyBusView } from "./supply-bus";
import { MACHINE_CATALOGUE, type MachineKind, type StackAcresMachineSnapshot } from "./machines";
import { buildingCues, finishedRunCount, roomHasMachines } from "./building-cues";
import { FEED_SILO_DAILY_FEEDS } from "./feed-silo";
import { seedsOpenedLine } from "./seed-unlocks";
import type { AcrePrice } from "./acres";
import {
  STACKACRES_QUEST_FLAGS,
  STACKACRES_QUEST_LABELS,
  nextStackAcresMilestone,
  stackacresMilestone,
  stackacresQuestFlags,
  type StackAcresQuestFlag,
  type StackAcresShopProgress,
} from "./shop-locks";
import { fieldReports } from "./field-report";
import type { HerdNews } from "./herd-news";
import type { StackAcresUnitSnapshot } from "./units";
import { SKILL_IDS, skillProgress, type SkillProgress, type SkillXp } from "./skills";
import { loanTerms, MARKET_PRICE, goldLabel, ownerVisit, tillShareLabel } from "./market-deal";

export type JournalCueKind =
  | "hungry"
  | "away"
  | "young"
  | "rest"
  | "pairing"
  | "fair"
  | "collect"
  | "contract"
  | "bus"
  | "ship"
  | "bus-soon"
  | "harvest"
  | "water"
  | "grow"
  | "sell"
  | "loaf"
  | "sow"
  | "seeds"
  | "make"
  | "build"
  | "gather"
  | "reach"
  | "idle";

const CUE_ORDER: readonly JournalCueKind[] = [
  "hungry",
  "away",
  "bus",
  "collect",
  "young",
  "contract",
  "ship",
  "harvest",
  "water",
  "rest",
  "pairing",
  "fair",
  "grow",
  "sell",
  "loaf",
  "sow",
  "seeds",
  "make",
  "build",
  "gather",
  "bus-soon",
  "reach",
  "idle",
];

export interface JournalCue {
  readonly kind: JournalCueKind;
  readonly line: string;
  readonly short: string;
  readonly where: string | null;
}

function cue(kind: JournalCueKind, line: string, where: string | null = null): JournalCue {
  const stop = line.indexOf(". ");
  return { kind, line, short: stop === -1 ? line : line.slice(0, stop + 1), where };
}

export interface JournalStep extends BuildCost {
  readonly built: boolean;
  readonly opens: string | null;
}

interface JournalChapter {
  readonly number: number;
  readonly title: string;
  readonly blurb: string;
  readonly done: boolean;
  readonly current: boolean;
  readonly steps: readonly JournalStep[];
  readonly goal: GoalCue | null;
}

interface JournalReachStep {
  readonly flag: StackAcresQuestFlag;
  readonly label: string;
  readonly done: boolean;
  readonly cost: string | null;
  readonly lines: readonly BuildLine[];
}

interface JournalWaiting {
  readonly key: string;
  readonly label: string;
  readonly detail: string;
  readonly fill: number | null;
  readonly ready: boolean;
}

export interface JournalView {
  readonly now: JournalCue;
  /** The current milestone's own next step, whatever else is more urgent. */
  readonly milestoneStep: string | null;
  readonly milestoneAt: string | null;
  /** The milestone waits on a machine that is still running. */
  readonly milestoneBusy: boolean;
  readonly waiting: readonly JournalWaiting[];
  readonly newFarm: boolean;
  readonly chapters: readonly JournalChapter[];
  readonly standing: number;
  readonly standingMax: number;
  readonly influence: number;
  readonly reach: readonly JournalReachStep[];
  readonly nextMilestoneOpens: readonly string[];
  readonly board: readonly FarmBoardLine[];
  readonly boardChanges: string | null;
  readonly bus: JournalBus | null;
  readonly market: JournalMarket | null;
  readonly skills: readonly SkillProgress[];
  readonly community: CommunitySupply | null;
  readonly revival: RevivalStages | null;
}

interface JournalMarketStep {
  readonly text: string;
  readonly done: boolean;
}

export interface JournalMarket {
  readonly kind: "road" | "loan";
  readonly title: string;
  readonly gold: number;
  readonly target: number;
  readonly fill: number;
  readonly steps: readonly JournalMarketStep[];
}

function journalMarket(input: JournalInput): JournalMarket | null {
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
      { text: "Sell vegetables and fish at your market booth, grain at the Grain Elevator, or hogs and steers at the Sale Barn.", done: enough },
      { text: `Save ${goldLabel(MARKET_PRICE)}, or ask him for a loan: nothing down, and you owe ${goldLabel(loanTerms(0).owed)}.`, done: enough },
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

export interface JournalBus {
  readonly view: StackAcresSupplyBusView;
  readonly phase: BusPhase;
  readonly hour: number;
}

export interface JournalInput {
  marketProgress?: MarketProgress;
  readonly workshop?: "unbuilt" | "stored" | "placed";
  /** Servings of bought feed left. */
  readonly feed?: number;
  /** The Chicken Coop, and what hens still need before they can move in (`henHomeMissing`). */
  readonly coop?: { readonly state: "unbuilt" | "stored" | "placed"; readonly missing: string | null };
  readonly gold: number;
  readonly community?: CommunitySupply;
  readonly revival?: RevivalStages;
  readonly market?: { readonly owned: boolean; readonly loanOwed: number; readonly day: number; readonly hour: number };
  readonly inventory: StackAcresInventory;
  readonly built: ReadonlySet<MachineKind>;
  readonly made: ReadonlySet<ChapterGoal>;
  readonly units: readonly StackAcresUnitSnapshot[];
  readonly contract: StackAcresContractRow | null;
  readonly progress: StackAcresShopProgress;
  readonly machines: readonly StackAcresMachineSnapshot[];
  readonly nowMs: number;
  readonly woodNodes: readonly { readonly ready: boolean }[];
  readonly stoneNodes: readonly { readonly ready: boolean }[];
  readonly forageNodes: readonly { readonly ready: boolean }[];
  readonly newFarm?: boolean;
  readonly firstDays?: { state: FirstDaysState; hour: number };
  readonly seedStock: SeedStock;
  readonly water?: number;
  readonly farmBoard: FarmBoardView | null;
  readonly acrePrice?: AcrePrice | null;
  readonly bus?: JournalBus | null;
  readonly skills?: SkillXp;
  readonly herdNews?: readonly HerdNews[];
  /** How many beds are dug outdoors. */
  readonly beds?: number;
  /** How many animals a night could take. */
  readonly unfenced?: number;
}

function journalGoal(goal: ChapterGoal, input: JournalInput): GoalCue {
  const next = chapterGoalCue(goal, input.inventory, input.machines, input);
  if (goal !== "bread" || next.busy || !next.at) return next;

  // Flour and bread have their own running hints. Another batch can still occupy the machine we need.
  const batch = input.machines.find(machine => machine.kind === next.at && machine.status === "working" && !machine.done);
  if (!batch?.recipeId) return next;
  const action = next.at === "mill" ? "grind your wheat" : "bake bread";
  return {
    at: next.at,
    busy: true,
    line: `When the ${MACHINE_CATALOGUE[next.at].label} finishes making ${RECIPE_CATALOGUE[batch.recipeId].label}, collect it and ${action}.`,
  };
}

function journalChapters(input: JournalInput): JournalChapter[] {
  let currentFound = false;
  return CHAPTERS.map((chapter) => {
    const steps = chapter.steps.map((kind) => ({
      ...buildCost(kind, input.gold, input.inventory),
      built: input.built.has(kind),
      opens: seedsOpenedLine(kind, input.built),
    }));
    const done = isChapterDone(chapter, input.built, input.made);
    const goal = !done && chapter.makes && steps.every((step) => step.built) ? journalGoal(chapter.makes, input) : null;
    const current = !done && !currentFound;
    if (current) currentFound = true;
    return { number: chapter.number, title: chapter.title, blurb: chapter.blurb, done, current, steps, goal };
  });
}

function nextBuilding(chapters: readonly JournalChapter[]): JournalStep | null {
  const current = chapters.find((chapter) => chapter.current);
  return current?.steps.find((step) => !step.built) ?? null;
}

function opensAtMilestone(count: number): string[] {
  const opens: string[] = [];
  for (const tier of STACKACRES_TOOL_TIERS) {
    const def = STACKACRES_TOOL_TIER_DEFS[tier];
    if (def.minimumMilestone === count) opens.push(`${def.label} at the Workshop`);
  }
  return opens;
}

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
      return costLines(STACKACRES_CATALOGUE.pig.seedCost, [], input.gold, input.inventory);
    case "cleared_oxfields":
      return costLines(STACKACRES_CATALOGUE.cattle.seedCost, [], input.gold, input.inventory);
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
    };
  });
}

const readyCount = (nodes: readonly { readonly ready: boolean }[]) =>
  nodes.filter((node) => node.ready).length;

function journalWaiting(input: JournalInput): JournalWaiting[] {
  const rows: JournalWaiting[] = fieldReports(input.units, input.beds).map(({ place, detail, ready }) => ({
    key: place,
    label: place === "beds" ? "The beds" : "The Greenhouse",
    detail,
    fill: null,
    ready,
  }));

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
      detail: `${silo.autoFeedsLeft} of ${FEED_SILO_DAILY_FEEDS} feeds left this real day`,
      fill: silo.autoFeedsLeft / FEED_SILO_DAILY_FEEDS,
      ready: false,
    });
  }

  // Something is always standing in the woods, so neither row may light the "something is ready" dot.
  const standing = readyCount(input.woodNodes);
  if (standing < input.woodNodes.length) {
    rows.push({
      key: "trees",
      label: "The trees",
      detail: `${input.woodNodes.length - standing} growing back`,
      fill: standing / input.woodNodes.length,
      ready: false,
    });
  }
  const rocks = readyCount(input.stoneNodes);
  if (rocks < input.stoneNodes.length) {
    rows.push({
      key: "boulders",
      label: "The boulders",
      detail: `${input.stoneNodes.length - rocks} growing back`,
      fill: rocks / input.stoneNodes.length,
      ready: false,
    });
  }
  if (input.forageNodes.length > 0) {
    const ripe = readyCount(input.forageNodes);
    rows.push({
      key: "bushes",
      label: "The bushes",
      detail: `${ripe} of ${input.forageNodes.length} ripe`,
      fill: ripe / input.forageNodes.length,
      ready: false,
    });
  }

  const animals = input.units.filter((unit) => isLivestock(unit.stock));
  if (animals.length > 0) {
    const away = animals.filter((unit) => unit.away).length;
    const hungry = animals.filter((unit) => unit.state === "hungry").length;
    const ready = animals.filter((unit) => unit.state === "ready" && !isMarketLivestock(unit.stock)).length;
    const toSell = animals.filter((unit) => unit.state === "ready" && isMarketLivestock(unit.stock)).length;
    rows.push({
      key: "animals",
      label: "The pens",
      detail:
        away > 0
          ? `${away} wandered off`
          : hungry > 0
            ? `${hungry} hungry`
            : ready > 0
              ? `${ready} ready to collect`
              : toSell > 0
                ? `${toSell} ready to sell`
                : `${animals.length} coming along${input.unfenced ? `, ${input.unfenced} not safe at night` : ""}`,
      fill: null,
      ready: away > 0 || hungry > 0 || ready > 0 || toSell > 0,
    });
  }

  return rows;
}

function listOf(parts: readonly string[]): string {
  return parts.length <= 1 ? (parts[0] ?? "") : `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}`;
}

const PIG_AND_ITS_FEED = STACKACRES_CATALOGUE.hog.seedCost + STACKACRES_FEED.feed_sack.cost;

/** A silo is no use before there is a hen that stays, and no hen comes before there is a coop. */
function keptHenCue({ coop, gold, inventory, units }: JournalInput): JournalCue {
  if (coop?.state === "stored") return cue("build", "Hens come next. Put your stored Chicken Coop back up from Bag → Build & arrange.", "The Homestead");
  if (coop?.state === "unbuilt") {
    const def = EMPIRE_BUILDINGS.coop;
    const lines = costLines(def.gold, def.materials, gold, inventory);
    if (!lines[0].met) {
      const pig = gold >= PIG_AND_ITS_FEED && !units.some((unit) => unit.stock === "hog");
      return cue("gather", `Hens come next, and they need a Chicken Coop. You're ${(def.gold - gold).toLocaleString("en-US")} Gold away.${pig ? " Raising a Feeder Pig from the Sale Barn earns well while you save." : ""}`);
    }
    const short = lines.find((line) => !line.met);
    if (short) return cue("gather", `You need ${short.need - short.have} more ${short.label} for the Chicken Coop. ${short.source}.`);
    return cue("build", "You can put up a Chicken Coop now. Choose a spot in Bag → Build & arrange.", "The Homestead");
  }
  const keep = stackacresStockPrice("hen");
  const keepLine = `${keep.toLocaleString("en-US")} Gold`;
  if (units.some((unit) => unit.stock === "hen")) {
    const leaves = "A rented hen leaves after one batch.";
    return gold < keep
      ? cue("gather", `${leaves} One to keep is ${keepLine}, and you're ${(keep - gold).toLocaleString("en-US")} away.`)
      : cue("build", `${leaves} You can buy one to keep for ${keepLine} under Sale Barn → Livestock.`, "Town Square");
  }
  if (coop?.missing) return cue("build", coop.missing, "The Homestead");
  if (gold >= keep) {
    return cue("build", `There's room in your coop for a hen. Buy one to keep for ${keepLine} under Sale Barn → Livestock, and feed it Spinach for an extra egg.`, "Town Square");
  }
  // One Spinach costs less than a serving of bought feed and adds an egg.
  return cue("build", `There's room in your coop for a hen. Rent one for ${STACKACRES_CATALOGUE.hen.seedCost} Gold a batch under Sale Barn → Livestock, and feed it Spinach for an extra egg.`, "Town Square");
}

/** The Feed Silo takes a very long time to save for. Until then Ray names the next thing the farm can reach (`journalReach`). */
function whileSavingCue(input: JournalInput, silo: JournalStep): JournalCue | null {
  if (silo.lines[0].met) return null;
  const next = journalReach(input).find((reach) => !reach.done);
  if (!next) return null;
  // The Progress page's words for new land leave out that it is bought first, by using the Hoe on it.
  const land = next.flag === "crop_fields_unlocked" && next.lines.length > 0;
  const goal = land ? "buy an acre at the south end and dig a bed there. Your Hoe shows the price" : next.label.charAt(0).toLowerCase() + next.label.slice(1);
  const short = next.lines.filter((line) => !line.met).map((line) => `${(line.need - line.have).toLocaleString("en-US")} more ${line.label}`);
  const now = short.length > 0 ? ` You need ${listOf(short)}.` : next.lines.length > 0 ? " You have enough for it now." : "";
  return cue("gather", `Next: ${goal}.${now} The ${silo.lines[0].need.toLocaleString("en-US")} Gold Feed Silo can wait.`);
}

function milestoneCue(input: JournalInput, chapters: readonly JournalChapter[]): JournalCue | null {
  const goal = chapters.find((chapter) => chapter.current)?.goal;
  const step = nextBuilding(chapters);
  const place = goal ? goal.at && buildPlace(goal.at) : step?.place;
  if (place === "Workshop" && input.workshop === "stored") {
    return cue("build", "Place your stored Workshop for free from Bag → Build & arrange.", "The Homestead");
  }
  if (place === "Workshop" && input.workshop === "unbuilt") {
    const { gold, materials } = EMPIRE_BUILDINGS.woodshed;
    const lines = costLines(gold, materials, input.gold, input.inventory);
    const short = lines.find(line => !line.met);
    if (short) return cue("gather", `You need ${short.need - short.have} more ${short.label} for the Workshop. ${short.source}.`);
    return cue("build", "Choose a spot for your Workshop in Bag → Build & arrange.", "The Homestead");
  }
  if (goal) return cue("make", goal.line, place ?? null);
  if (!step) return null;
  if (step.kind === "feed_silo" && !input.units.some((unit) => unit.stock === "hen" && unit.permanent)) {
    return keptHenCue(input);
  }
  if (step.kind === "feed_silo") {
    const nearer = whileSavingCue(input, step);
    if (nearer) return nearer;
  }
  const why = STEP_WHY[step.kind] ? ` ${STEP_WHY[step.kind]}` : "";
  if (step.affordable) return cue("build", `You can put up the ${step.name} now.${why}`, step.place);
  const short = step.lines.find((line, index) => index > 0 && !line.met && line.source !== null);
  const gold = step.lines[0];
  const goldShort = gold.met ? "" : ` and ${(gold.need - gold.have).toLocaleString("en-US")} more Gold`;
  if (short) return cue("gather", `The ${step.name} still wants ${short.need - short.have} more ${short.label}${goldShort}. ${short.source}.${why}`);
  return cue("gather", `The ${step.name} is ${(gold.need - gold.have).toLocaleString("en-US")} Gold away. ${gold.source}.${why}`, step.place);
}

/** A tick remembers past work. Only the live crop and inventory can tell Ray what can be done now. */
function firstDaysCue(input: JournalInput, milestone: JournalCue | null): JournalCue | null {
  if (!input.firstDays || input.firstDays.state.hidden) return null;
  const { state, hour } = input.firstDays;
  if (firstDaysComplete(state)) {
    return milestone && !input.made.has("bread") ? { ...milestone, kind: "loaf" } : null;
  }
  if (!firstDaysDone(state, "plant")) return null;
  if (!firstDaysDone(state, "pick")) {
    const crop = input.units.find((unit) => !isLivestock(unit.stock) && unit.state === "ready");
    if (crop) return cue("harvest", `Your ${stackacresStockNoun(crop.stock, 1)} is ripe. Tap the plant to pick it.`);
    const growing = input.units.some(
      (unit) => !isLivestock(unit.stock) && unit.state === "working" && unit.isWatered && unit.growDays != null,
    );
    if (!growing) return null;
    const early = sellBeforeNight(state, input.inventory, hour);
    if (early) return cue("sell", `Crops grow at 6 AM. ${sellLine(early, input.inventory, input.marketProgress)}`);
    const sleep = canSleepAt(hour) || earlyNight(hour, input.units) ? "You can sleep in the house now" : "You can sleep in the house from 6 PM";
    return cue("grow", `Crops grow at 6 AM. ${sleep}.`);
  }
  const crop = sellBeforeNight(state, input.inventory, hour);
  return crop && cue("sell", sellLine(crop, input.inventory, input.marketProgress));
}

function sellLine(crop: StackAcresCrop, inventory: StackAcresInventory, progress?: MarketProgress): string {
  const buyer = townBuyerFor(crop)!;
  if (buyer === "market-booth") return `You've got ${machineItemLabel(crop, inventoryQuantity(inventory, crop))}. Take the west road. ${marketDirections(progress)}`;
  return `You've got ${machineItemLabel(crop, inventoryQuantity(inventory, crop))}. Take the west road to the ${TOWN_BUYERS[buyer].title} in Town Square. Tap the counter inside.`;
}

function candidateCues(input: JournalInput, milestone: JournalCue | null): JournalCue[] {
  const cues: JournalCue[] = [];

  const hungry = input.units.filter((unit) => unit.state === "hungry" && !unit.away && isLivestock(unit.stock));
  if (hungry.length > 0) {
    const kinds = [...new Set(hungry.map((unit) => unit.stock))].map((stock) => stackacresStockNoun(stock, hungry.filter((unit) => unit.stock === stock).length));
    const noStraw = hungry.every((unit) => requiresBedding(unit.stock)) && inventoryQuantity(input.inventory, "straw") < 1;
    const noFeed = input.feed === 0 && hungry.every((unit) => shelfFeedFor(unit.stock, input.inventory) < 1);
    const [be, them] = hungry.length === 1 ? ["is", "it"] : ["are", "them"];
    // Only hogs and steers are hungry once grown (`finishedBeforeHungry`): one meal stands between them and the sale barn.
    const grown = hungry.every((unit) => unit.hungryAt !== null && Date.parse(unit.hungryAt) >= Date.parse(unit.readyAt));
    const why = grown ? `One more meal and you can sell ${them}.` : `Nothing more comes until you feed ${them}.`;
    cues.push(cue("hungry", `Your ${listOf(kinds)} ${be} hungry. ${why}${noFeed ? ` ${FEED_SHORT}` : noStraw ? ` ${STRAW_SHORT}` : ""}`, "The pens"));
  }

  const gone = input.units.find((unit) => unit.away);
  if (gone?.away) cues.push(cue("away", herdAwayLine(`Your ${stackacresStockNoun(gone.stock, 1)} ${unitName(gone)}`, gone.away, input.nowMs), "The pens"));

  for (const waiting of buildingCues(input)) cues.push(cue("collect", waiting.line, waiting.where));

  for (const { kind, line } of input.herdNews ?? []) cues.push(cue(kind, line));

  const bus = input.bus;
  if (bus && bus.phase.kind === "here" && !bus.view.full) {
    const wants = bus.view.lines.filter((line) => line.loaded < line.need).map((line) => machineItemLabel(line.item, line.need - line.loaded));
    cues.push(cue("bus", `The town truck is on your farm until ${clockLabel(BUS_LEAVES_HOUR)}. It still wants ${listOf(wants)}.`, TRUCK_WHERE));
  }
  if (bus && bus.phase.kind !== "here" && !(bus.phase.kind === "coming" && bus.phase.daysAway > 1)) {
    const short = bus.view.lines.filter((line) => line.held < line.need);
    if (short.length > 0) {
      const when = bus.phase.kind === "due" ? "this morning" : "tomorrow morning";
      cues.push(cue("bus-soon", `The town truck comes ${when} for ${listOf(bus.view.lines.map((line) => machineItemLabel(line.item, line.need)))}. The barn is short.`));
    }
  }

  const contract = input.contract;
  if (contract && canFulfillContract(inventoryQuantity(input.inventory, contract.item), contract)) {
    cues.push(
      cue("contract", `You've got the ${machineItemLabel(contract.item, contract.quantity)} the town asked for.`, "Supply Board"),
    );
  }

  const toSell = input.units.filter((unit) => unit.state === "ready" && isMarketLivestock(unit.stock));
  if (toSell.length > 0) {
    const kinds = [...new Set(toSell.map((unit) => unit.stock))].map((stock) => stackacresStockNoun(stock, toSell.filter((unit) => unit.stock === stock).length));
    const what = `Your ${listOf(kinds)} ${toSell.length === 1 ? "is" : "are"}`;
    cues.push(cue("ship", `${what} ready to sell. Take ${toSell.length === 1 ? "it" : "them"} to the sale barn in town.`, "Town Square"));
  }

  const starter = firstDaysCue(input, milestone);
  if (starter) cues.push(starter);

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

  const planted = input.units.some((unit) => !isLivestock(unit.stock));
  if (!planted) {
    const seedCount = Object.values(input.seedStock).reduce((sum, held) => sum + (held ?? 0), 0);
    const wheatToMill = inventoryQuantity(input.inventory, "wheat") >= RECIPE_CATALOGUE.flour.inputs[0].quantity;
    if (seedCount > 0) {
      // Said after every harvest too, when the beds are already dug: so not "yet", and digging only if it's needed.
      const tip = input.firstDays && firstDaysTip(input.firstDays.state);
      cues.push(cue("sow", tip ?? "Nothing's growing. Sow what's in your seed pouch and water it. Dig a bed first if you need one."));
    } else if (!wheatToMill) {
      cues.push(cue("seeds", `You're out of seed. Cora sells it at ${SEED_SELLER_WHERE}.`, "Town Square"));
    }
  }

  if (milestone) cues.push(milestone);

  const next = nextStackAcresMilestone(input.progress);
  if (next) {
    cues.push(cue("reach", `${STACKACRES_QUEST_LABELS[next]}, and the farm reaches further.`));
  }

  cues.push(cue("idle", "Nothing's waiting on you. Sow something and see who turns up."));
  return cues;
}

function journalCue(input: JournalInput, milestone: JournalCue | null): JournalCue {
  const cues = candidateCues(input, milestone);
  for (const kind of CUE_ORDER) {
    const cue = cues.find((candidate) => candidate.kind === kind);
    if (cue) return cue;
  }
  throw new Error("no journal cue matched the priority ladder");
}

/** What to walk up to there. The step is still on screen once the farmer is inside, where the place's own name is no help. */
const BUILT_AT: Readonly<Record<string, string>> = { House: "stove in your house", Workshop: "workbench in your Workshop" };

export function journalView(input: JournalInput): JournalView {
  const chapters = journalChapters(input);
  const step = milestoneCue(input, chapters);
  const milestone = stackacresMilestone(input.progress);
  const busy = chapters.find((chapter) => chapter.current)?.goal?.busy ?? false;
  return {
    now: journalCue(input, step),
    milestoneStep: !busy && step?.where && step.where !== "The Homestead" && (step.kind === "build" || step.kind === "make")
      ? `Head to the ${BUILT_AT[step.where] ?? step.where}. ${step.line}`
      : step?.line ?? null,
    milestoneAt: step?.where ?? null,
    milestoneBusy: busy,
    newFarm: input.newFarm === true,
    waiting: journalWaiting(input),
    chapters,
    standing: 1 + stackacresMilestone(input.progress),
    standingMax: 1 + STACKACRES_QUEST_FLAGS.length,
    influence: input.progress.influence,
    reach: journalReach(input),
    nextMilestoneOpens: milestone >= STACKACRES_QUEST_FLAGS.length ? [] : opensAtMilestone(milestone + 1),
    board: input.farmBoard?.lines ?? [],
    boardChanges: boardChangesLine((input.farmBoard?.lines ?? []).filter((line) => !line.claimed), new Date(input.nowMs)),
    bus: input.bus ?? null,
    market: journalMarket(input),
    skills: SKILL_IDS.map((id) => skillProgress(id, input.skills?.[id] ?? 0)),
    community: input.community ?? null,
    revival:
      input.revival && ((input.community && input.community.shelter + input.community.grocery > 0) || Object.values(input.revival).some((stage) => stage > 0))
        ? input.revival
        : null,
  };
}

