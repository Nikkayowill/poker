/**
 * Ray's walk-through: the guided first loop a new farm gets once.
 *
 * Ray walks ahead to each place in turn and waits there. The player follows. When they reach him he
 * talks, one click at a time, and the game holds until they have read it. Then he asks for one thing
 * (dig a bed, plant, fill the can, water, pick, sell) and the walk-through waits until the player has
 * done exactly that. Nothing here moves Gold or touches the server: it only watches what the player
 * already did, so a step can never be passed by tapping through the words.
 *
 * Ray himself is the marker. The map gets no arrows or rings over things; he stands at the spot and
 * the line on screen says what to do there. Between maps he waits at the gate that leads on.
 *
 * Pure: the shell feeds it signals (use-stackacres-tutorial.ts), the scene stands Ray where
 * `tutorialLeadPoint` says.
 */

import type { TopdownArea } from "@/lib/stackacres-td/field";
import type { Point } from "@/lib/stackacres-td/movement";

export type TutorialArea = TopdownArea;

/** Something the player did that a step can be waiting for. */
export type TutorialSignal = "dug" | "planted" | "watered" | "sold" | "hunted";

export type TutorialStepId =
  | "welcome"
  | "dig"
  | "plant"
  | "water"
  | "well"
  | "house"
  | "cave"
  | "woods"
  | "tag"
  | "farfield"
  | "sell"
  | "market"
  | "done";

export interface TutorialStep {
  readonly id: TutorialStepId;
  readonly area: TutorialArea;
  /** Where Ray waits. The player has arrived when they are near him. */
  readonly stand: Point;
  /** What the screen says while Ray is walking and the player has not caught up: "Follow Ray to the field." */
  readonly go: string;
  /** Ray's words, one click each. */
  readonly pages: readonly string[];
  /** The one thing he asks for after he has talked, or null when the step is only a stop on the way. */
  readonly task: { readonly signal: TutorialSignal; readonly line: string } | null;
}

/**
 * Every stop, in order. Every point is checked against its map (tutorial.test.ts).
 * The words are Ray's: short, plain, and each one says where to look or what to press.
 */
export const TUTORIAL_STEPS: readonly TutorialStep[] = [
  {
    id: "welcome",
    area: "homestead",
    stand: { x: 452, y: 322 },
    go: "Walk over to Ray.",
    pages: [
      "Right. Let me show you how this place works.",
      "I'll stop at each spot and tell you what to do. Then it's your turn. Stay close.",
    ],
    task: null,
  },
  {
    id: "dig",
    area: "homestead",
    stand: { x: 520, y: 360 },
    go: "Follow Ray to the field.",
    pages: [
      "This grass is yours to dig. Every crop starts with a bed.",
      "Pick the Hoe from your tool belt. Then tap bare grass next to me. Digging is free.",
    ],
    task: { signal: "dug", line: "Pick the Hoe, then tap bare grass to dig a bed." },
  },
  {
    id: "plant",
    area: "homestead",
    stand: { x: 520, y: 360 },
    go: "Follow Ray to the field.",
    pages: ["Now seed. Pick the seed pouch, then tap your bed. You've got radish seed. It's the quickest crop there is."],
    task: { signal: "planted", line: "Pick the seed pouch, then tap your bed." },
  },
  {
    id: "water",
    area: "homestead",
    stand: { x: 520, y: 360 },
    go: "Follow Ray back to the field.",
    pages: ["Seeds need water. Pick the can from your tool belt and tap your bed. It's full to start."],
    task: { signal: "watered", line: "Pick the can, then tap your bed." },
  },
  {
    id: "well",
    area: "homestead",
    stand: { x: 452, y: 322 },
    go: "Follow Ray to the well.",
    pages: ["That's the well. When your can runs dry, walk up and tap it to fill the can again.", "Soil dries out every morning. Water your crops each day, because a crop only grows overnight if it was watered."],
    task: null,
  },
  {
    id: "house",
    area: "homestead",
    stand: { x: 473, y: 304 },
    go: "Follow Ray to the house.",
    pages: [
      "That's your house. The kitchen is inside.",
      "Fishing and chopping wear you out. When you're tired, eat in the kitchen. Bread, stew, salad and cake all put the energy back.",
    ],
    task: null,
  },
  {
    id: "cave",
    area: "homestead",
    stand: { x: 944, y: 200 },
    go: "Follow Ray up to the cave.",
    pages: [
      "See the cave in the hill? It opens onto the Deep Woods. That's where you hunt.",
      "Meat comes from in there. Come on through and I'll show you how it's done.",
    ],
    task: null,
  },
  {
    id: "woods",
    area: "thicket",
    stand: { x: 300, y: 380 },
    go: "Follow Ray through the cave.",
    pages: [
      "The Deep Woods. Rabbits, deer and boar live in here. You only take grown ones, and only with a clean shot.",
      "Tap the grassy clearing next to me and something turns up. Walk up on it slow. A stalk costs some energy.",
      "When it's close, press and hold to steady your breath. Let go with the ring in the green. Let go in the red and it just runs off.",
    ],
    task: { signal: "hunted", line: "Tap the clearing, creep up, hold, and let go in the green." },
  },
  {
    id: "tag",
    area: "thicket",
    stand: { x: 300, y: 380 },
    go: "Walk back over to Ray.",
    pages: [
      "Rabbits are free to take, any time you like.",
      "Deer and boar need a Hunting Tag. The Supply Store sells a few each game week. Come back when you have one.",
    ],
    task: null,
  },
  {
    id: "farfield",
    area: "empire",
    stand: { x: 160, y: 240 },
    go: "Follow Ray through the east gate to the Far Field.",
    pages: [
      "This is the Far Field. Flat ground and plenty of it.",
      "When you have the Gold, you build out here. Barns, pens, a silo. Sell first, build second.",
    ],
    task: null,
  },
  {
    id: "sell",
    area: "city",
    stand: { x: 467, y: 410 },
    go: "Follow Ray across the west bridge to Town Square.",
    pages: [
      "Town Square. Three folks here buy what you grow. Gus takes grain, Iris takes vegetables and eggs, Hank takes animals.",
      "I left three carrots in your barn from my cellar. Walk up to Iris, tap her and sell one. She keeps shop from morning to evening. If she's gone home, sleep in your bed and come back.",
    ],
    task: { signal: "sold", line: "Tap Iris and sell a carrot." },
  },
  {
    id: "market",
    area: "city",
    stand: { x: 498, y: 372 },
    go: "Follow Ray to the Market.",
    pages: [
      "See the big shop? That's the Market. It isn't yours yet. It costs 100,000 Gold.",
      "Sell what you grow and save up. The owner stops by twice a week. When you've the money, talk to him.",
    ],
    task: null,
  },
  {
    id: "done",
    area: "city",
    stand: { x: 498, y: 372 },
    go: "Walk over to Ray.",
    pages: [
      "That's the whole loop. Dig, plant, water, pick, sell. Then save for the Market.",
      "Radishes grow overnight. Go to bed after 6 PM, and when you wake up they're ready. Tap them to pick. Your Objectives always say what to do next. I'll be around.",
    ],
    task: null,
  },
];

/** Which maps join, for working out where Ray waits while the player is somewhere else. */
const NEIGHBOURS: Readonly<Record<string, readonly TutorialArea[]>> = {
  homestead: ["empire", "city", "thicket"],
  empire: ["homestead"],
  city: ["homestead", "grocery"],
  grocery: ["city"],
  thicket: ["homestead"],
};

/** Where Ray waits inside a map, in front of the gate that leads to the next one. Each is open ground. */
export const TUTORIAL_GATE_POINTS: Readonly<Record<string, Readonly<Record<string, Point>>>> = {
  homestead: { empire: { x: 984, y: 480 }, city: { x: 40, y: 464 }, thicket: { x: 944, y: 184 } },
  empire: { homestead: { x: 40, y: 240 } },
  city: { homestead: { x: 928, y: 456 } },
  thicket: { homestead: { x: 300, y: 420 } },
};

/** The first map to head for on the way from `from` to `to`, or null when they do not join up. */
export function tutorialNextHop(from: TutorialArea, to: TutorialArea): TutorialArea | null {
  if (from === to) return null;
  const seen = new Set<string>([from]);
  let frontier: { area: TutorialArea; first: TutorialArea }[] = (NEIGHBOURS[from] ?? []).map((area) => ({ area, first: area }));
  while (frontier.length > 0) {
    const next: typeof frontier = [];
    for (const { area, first } of frontier) {
      if (seen.has(area)) continue;
      seen.add(area);
      if (area === to) return first;
      for (const onward of NEIGHBOURS[area] ?? []) next.push({ area: onward, first });
    }
    frontier = next;
  }
  return null;
}

/**
 * Where Ray should be standing on the map the player is on: at the step's own spot if it is on this map,
 * otherwise at the gate that leads toward it. Null when this map is off the route (a room), and Ray is
 * left to his own day.
 */
export function tutorialLeadPoint(step: TutorialStep, area: TutorialArea): Point | null {
  if (step.area === area) return step.stand;
  const hop = tutorialNextHop(area, step.area);
  return hop ? (TUTORIAL_GATE_POINTS[area]?.[hop] ?? null) : null;
}

/* ------------------------------------------------------------------ */
/* Where the walk-through is                                           */
/* ------------------------------------------------------------------ */

/** `arrive`: Ray is waiting and the player has not reached him. `talk`: his words, a click each.
 *  `do`: he has asked for one thing and is waiting for it. */
export type TutorialPhase = "arrive" | "talk" | "do";

export interface TutorialState {
  /** Index into TUTORIAL_STEPS. Equal to its length once finished. */
  readonly step: number;
  readonly phase: TutorialPhase;
  /** Which of the step's pages is up while `talk`. */
  readonly page: number;
}

export const TUTORIAL_START: TutorialState = { step: 0, phase: "arrive", page: 0 };

export function tutorialFinished(state: TutorialState): boolean {
  return state.step >= TUTORIAL_STEPS.length;
}

export function tutorialStep(state: TutorialState): TutorialStep | null {
  return TUTORIAL_STEPS[state.step] ?? null;
}

const nextStep = (state: TutorialState): TutorialState => ({ step: state.step + 1, phase: "arrive", page: 0 });

/** The player reached Ray. Only means something while the walk-through is waiting for that. */
export function tutorialArrived(state: TutorialState): TutorialState {
  return state.phase === "arrive" && !tutorialFinished(state) ? { ...state, phase: "talk", page: 0 } : state;
}

/** The player clicked through one page. After the last, the step either asks for its one thing or ends. */
export function tutorialNext(state: TutorialState): TutorialState {
  const step = tutorialStep(state);
  if (!step || state.phase !== "talk") return state;
  if (state.page + 1 < step.pages.length) return { ...state, page: state.page + 1 };
  return step.task ? { ...state, phase: "do", page: 0 } : nextStep(state);
}

/** The player did something. Moves on only if it is the very thing Ray asked for. */
export function tutorialNote(state: TutorialState, signal: TutorialSignal): TutorialState {
  const step = tutorialStep(state);
  if (!step || state.phase !== "do" || step.task?.signal !== signal) return state;
  return nextStep(state);
}

/** What the screen shows for a state: Ray's words with a button, one line saying what to do, or nothing. */
export type TutorialScreen =
  | { readonly kind: "dialog"; readonly text: string; readonly button: string; readonly last: boolean; readonly progress: string }
  | { readonly kind: "task"; readonly line: string; readonly progress: string }
  | null;

export function tutorialScreen(state: TutorialState): TutorialScreen {
  const step = tutorialStep(state);
  if (!step) return null;
  const progress = `${state.step + 1} of ${TUTORIAL_STEPS.length}`;
  if (state.phase === "arrive") return { kind: "task", line: step.go, progress };
  if (state.phase === "do" && step.task) return { kind: "task", line: step.task.line, progress };
  const last = state.page + 1 >= step.pages.length;
  return { kind: "dialog", text: step.pages[state.page], button: last ? (step.task ? "Got it" : "Okay") : "Next", last, progress };
}

/**
 * What an action the farm confirmed means to the walk-through, or null when it means nothing to it.
 * A shot only counts when it was clean: a release in the red spooks the animal and Ray keeps waiting.
 */
export function tutorialSignalFor(action: string, result?: { cleanShot?: boolean }): TutorialSignal | null {
  switch (action) {
    case "place-soil-tile":
      return "dug";
    case "stock":
      return "planted";
    case "water":
      return "watered";
    case "sell":
      return "sold";
    case "take-shot":
      return result?.cleanShot ? "hunted" : null;
    default:
      return null;
  }
}

/* ------------------------------------------------------------------ */
/* Remembering where they got to                                       */
/* ------------------------------------------------------------------ */

/** A reload or a closed tab picks up at the same step. It is guidance, not game truth, so it stays on the device. */
export function tutorialStorageKey(profileId: string): string {
  return `stackacres-tutorial:${profileId}`;
}

export function serializeTutorial(state: TutorialState): string {
  // The step is saved by name as well as by number, so adding a step later cannot move anyone's place.
  const id = TUTORIAL_STEPS[state.step]?.id ?? null;
  return JSON.stringify({ ...state, id });
}

/** The walk-through's steps as they stood before the hunting stops were added. A save with no step name is read against these. */
const LEGACY_STEP_IDS: readonly TutorialStepId[] = ["welcome", "dig", "plant", "water", "well", "house", "farfield", "sell", "market", "done"];

/** What was saved, or null for nothing usable. A step that no longer exists reads as finished. */
export function parseTutorial(raw: string | null): TutorialState | null {
  if (!raw) return null;
  try {
    const value: unknown = JSON.parse(raw);
    if (typeof value !== "object" || value === null) return null;
    const { step, phase, page, id } = value as Record<string, unknown>;
    if (typeof step !== "number" || !Number.isInteger(step) || step < 0) return null;
    if (phase !== "arrive" && phase !== "talk" && phase !== "do") return null;
    if (typeof page !== "number" || !Number.isInteger(page) || page < 0) return null;
    let known = TUTORIAL_STEPS.length;
    if (typeof id === "string") {
      const at = TUTORIAL_STEPS.findIndex((candidate) => candidate.id === id);
      known = at >= 0 ? at : Math.min(step, TUTORIAL_STEPS.length);
    } else if (step < LEGACY_STEP_IDS.length) {
      known = TUTORIAL_STEPS.findIndex((candidate) => candidate.id === LEGACY_STEP_IDS[step]);
      if (known < 0) known = TUTORIAL_STEPS.length;
    }
    const pages = TUTORIAL_STEPS[known]?.pages.length ?? 1;
    return { step: known, phase, page: Math.min(page, pages - 1) };
  } catch {
    return null;
  }
}

/** Near enough to Ray to count as having caught up, in map units. */
export const TUTORIAL_NEAR_RAY = 72;
