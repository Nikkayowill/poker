/** The map scene's settings and small types: reaches, timings, art keys and helper shapes. Kept apart so scene.ts is the scene itself. */

import type { HuntingWeapon } from "@/lib/stackacres/hunting";
import type { Timber } from "@/lib/stackacres-td/land-obstacles";
import { HOMESTEAD_DOCK, HOMESTEAD_DOCK_END, type TopdownArea } from "@/lib/stackacres-td/field";
import { WORKSITE_TUNING } from "@/lib/stackacres-td/worksite";
import { STAFF_SPRITES, STORE_SHOPPERS } from "@/lib/stackacres-td/store-cast";
import { MARKET_OWNER } from "@/lib/stackacres/market-deal";
import type { Footprint, Point } from "@/lib/stackacres-td/movement";
import Phaser from "phaser4";
import type { CastOut, FarmerAction, StackAcresSceneUnit, StackAcresWorldCallbacks, TapPoint } from "../stackacres/world-contract";
import type { SwingTool } from "@/lib/stackacres-td/swing";
import type { RevivalGate } from "@/lib/stackacres/revival";
import type { LightPoint } from "./daylight-layer";
import type { Emitter } from "./chimney-smoke";
import type { AmbientSpec } from "./ambient-life";
import type { WaterSpec } from "@/lib/stackacres-td/water";
import type { AreaAnimal, ResidentFacts } from "./livestock";
import type { WorldPoint } from "@/lib/stackacres/world";
import type { FishingDepth, FishingWater } from "@/lib/stackacres/fishing";
import type { FishingGear } from "@/lib/stackacres/toolbelt";
import type { CastPhase, CastSide } from "@/lib/stackacres-td/fishing-cast";
import type { CastOptions } from "@/lib/stackacres-td/cast-water";
import type { Rope } from "@/lib/stackacres-td/fishing-line";

export const ASSETS = "/stackacres-td";

export const AREAS: TopdownArea[] = [
  "homestead", "workshop", "farmhouse",
  "empire",
  "city", "grocery", "lounge", "gym", "postoffice", "elevator", "generalstore", "salebarn", "restaurant",
  "roadside",
  "thicket",
];

export const LOADS_WITH: Record<TopdownArea, TopdownArea> = {
  homestead: "homestead", workshop: "homestead", farmhouse: "homestead",
  empire: "empire",
  city: "city", grocery: "city", lounge: "city", gym: "city", postoffice: "city", elevator: "city", generalstore: "city", salebarn: "city", restaurant: "city",
  roadside: "roadside",
  thicket: "thicket",
};

/** Atlases an area draws from beyond its own props sheet. */
const AREA_ATLASES: Partial<Record<TopdownArea, readonly string[]>> = { homestead: ["decor"], city: ["decor"], grocery: ["decor"], restaurant: ["pieces", "bakery-props"], farmhouse: ["pieces"] };

/** The bakery has its own floor plan but shares the restaurant asset bundle. */
const AREA_GROUNDS: Partial<Record<TopdownArea, readonly string[]>> = { restaurant: ["bakery"] };

export function areaArt(area: TopdownArea, spec: AreaSpec): { key: string; file: string; atlas: boolean }[] {
  const dir = `${ASSETS}/areas/${area}`;
  const art = Array.from({ length: spec.frames }, (_, f) => ({ key: `ground:${area}:${f}`, file: `${dir}/ground-${f}`, atlas: false }));
  for (const look of AREA_GROUNDS[area] ?? []) art.push({ key: `ground:${area}:${look}`, file: `${dir}/ground-${look}`, atlas: false });
  if (spec.water) art.push({ key: `water:${area}`, file: `${dir}/water`, atlas: false });
  for (const sheet of ["props", "anims", ...(AREA_ATLASES[area] ?? [])]) art.push({ key: `${sheet}:${area}`, file: `${dir}/${sheet}`, atlas: true });
  return art;
}

export function shrunk(image: HTMLImageElement | HTMLCanvasElement, width: number, height: number): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("No 2D canvas to shrink a picture on.");
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(image, 0, 0, width, height);
  return canvas;
}

export const AREA_NAMES: Record<TopdownArea, string> = {
  homestead: "The Homestead",
  workshop: "Workshop",
  farmhouse: "Your House",
  empire: "The Far Field",
  grocery: "The Market",
  lounge: "The Lantern Lounge",
  gym: "The Gym",
  postoffice: "The Post Office",
  elevator: "Grain Elevator",
  generalstore: "General Store",
  salebarn: "Sale Barn",
  restaurant: "The Restaurant",
  city: "Town Square",
  roadside: "Country Road",
  thicket: "The Deep Woods",
};

export const STALL_CLOSED = "Closed for now. Opens in the morning";

export const STALL_AWAY = "Stepped away. Back soon";

export const STALL_REACH = 90;

export const TRAVEL_MS = 320;

/** How near a gate he comes before that place's pictures start loading, and how far off before they are let go. */
export const WARM_GATE_REACH = 360;

export const WARM_RELEASE_REACH = 720;

export const WARM_RETRY_MS = 15_000;

export const PA_CHECK_MS = 1000;

export const PA_GAP_MS = [45_000, 100_000] as const;

export const PA_FIRST_MS = [20_000, 45_000] as const;

export const GROCERY_SETTLE_MS = 90_000;

export const RESTAURANT_SYNC_MS = 200;

export const MARKET_TUNING = { ...WORKSITE_TUNING, maxCustomers: Math.min(WORKSITE_TUNING.maxCustomers, STORE_SHOPPERS.length) };

export const CHOICES_REACH = 90;

export const CHOICES_IDLE_MS = 12_000;

export const PA_WORDS_AFTER_MS = 1100;

export const BEEP_GAP_MS = 350;

export const NPC_STEP_HEARD_PX = 140;

export const NPC_STEP_LOUDNESS = 0.4;

export const FENCE_FRAME = { width: 16, height: 32, foot: 12 } as const;

export const BEYOND = 1600;

export const FOREST_SCALE = 0.5;

export const FOREST_SHRINK = 16;

export const FALL_SPEED = 40;

export const GREENHOUSE = {
  tag: "greenhouse",
  art: "/stackacres-td/common/building-greenhouse.png",
  source: "greenhouse-source",
  texture: "greenhouse",
  width: 100,
  scale: 0.5,
  front: { x: 0.49, y: 0.87 },
} as const;

export const TRAVEL_DEPTH = 20_000;

/** Over a building held above ground it cannot stand on: the red squares under it are mostly hidden by the building. */
export const GHOST_BLOCKED_TINT = 0xff7a66;

export const SLEEP_BEAT_MS = 450;

export const SLEEP_FADE_MS = 900;

export const SLEEP_FADE_REDUCED_MS = 150;

export const SLEEP_DARK_MS = 700;

export const CHARACTERS = ["farmer", "ray", "pierre", "ivy", "earl"];

/** The map can't stand without these. Anything else missing leaves a gap in the picture, not a dead farm. */
export const CORE_ART = ["common", "buildings", "farmer"];

/** One drawing of a campfire, a fountain or the washing. */
export const DECOR_FRAME_MS = 150;

export const POSTMAN = "postman";

export const PLACE_CHARACTERS: Partial<Record<TopdownArea, readonly string[]>> = {
  city: [...STAFF_SPRITES, ...STORE_SHOPPERS, MARKET_OWNER.id, ...MARKET_OWNER.guards, POSTMAN],
};

export const MARKET_OWNER_SPOTS: Record<string, Point> = { marlowe: { x: 232, y: 216 }, rocco: { x: 204, y: 224 }, dutch: { x: 260, y: 224 } };

export const MARKET_OWNER_NAMES: readonly string[] = [MARKET_OWNER.id, ...MARKET_OWNER.guards];

export const PINNED_CLOCK_MS_PER_HOUR = 3_600_000;

export const EMPIRE_ENABLED: boolean = true;

/** The destination of a tap on the Homestead dock. */
export const DOCK_CAST_SPOT: Point = HOMESTEAD_DOCK_END;

export const DOCK_PLANKS = new Phaser.Geom.Rectangle(HOMESTEAD_DOCK.x, HOMESTEAD_DOCK.y, HOMESTEAD_DOCK.width, HOMESTEAD_DOCK.height);

export const NEAR_WATER = 64;

export const BANK_TAP_REACH = 24;

export const NEAR_SHORE = 36;

export const WALK_SPEED = 72;

export const WALK_TIMED_FOR = 72;

export const WATER_FRAME_MS = 170;

export const CHARGE_MS = 350;

export const ROW_RIPPLE_MS = 55;

export const HEALTH_BAR_MS = 2600;

export const HEALTH_BAR_DEPTH = 1_000_000;

export const GYM_SESSION_MS = 2400;

export const REACH = 26;

export const TAP_SLOP = 14;

/** After a Safari pinch event, a wheel with Ctrl held is the same pinch reported twice. */
export const GESTURE_OWNS_PINCH_MS = 500;

export const CAMERA_RETURN_RATE = 0.18;

export const HOVER_LOOK_MS = 70;

export const TAP_LABEL_MS = 2200;

export const ZOOM_SETTLE_RATE = 0.3;

export const CAMERA_HOME_EPSILON = 0.5;

/** How close to the side of the screen a building being placed may sit. */
export const SPOT_EDGE_CSS = 24;

export const ZOOM_SETTLE_EPSILON = 0.01;

/** What an animal gives up, as it hops into his hands (./livestock.ts draws the animal itself). */
export const PRODUCE_ART = { "produce-hen": "food-egg-16", "produce-pig": "product-wool-16", "produce-cattle": "tool-milk-16" } as const;

/** How near a spot in front of him an animal has to stand to be the one he means. */
export const ANIMAL_REACH = 20;

/** How long he waits for an animal he walked over to, while it comes to the near side of its pen. */
export const ANIMAL_WAIT_MS = 1600;

/** An animal over a fence is close enough at this distance, in map px. */
export const ANIMAL_ARMS_LENGTH = 34;

/** How long the bell rings in their ears, and how long before it can be rung again. */
export const BELL_MS = 4200;

export type Dir = "down" | "up" | "left" | "right";

export const STANDING: Record<Dir, string> = { down: "1", up: "5", left: "9", right: "13" };

export const ACTIONS: Record<FarmerAction, { anim: string; repeat: number }> = {
  water: { anim: "water", repeat: 1 },
  harvest: { anim: "harvest", repeat: 0 },
  hoe: { anim: "hoe", repeat: 0 },
  plant: { anim: "plant", repeat: 0 },
  fence: { anim: "chop", repeat: 0 },
};

export const SEED_COLOURS = [0x5a3a1e, 0x8a5a2a, 0x3d2a14] as const;

export const CHIP_PIECES = 2;

export const CHIP_COLOURS: Readonly<Record<SwingTool, readonly number[]>> = {
  axe: [0xae6b33, 0x7f3c26, 0xc9b58a],
  pick: [0x9b96a7, 0x514e5c, 0x3f3d47],
  hoe: [0xc58a55, 0x9b653d],
};

export const LEAF_COLOURS = [0x1f6c1f, 0x449328, 0x74b437] as const;

export const RECENT_SWING_MS = 5000;

export const PIECES_LAND_ABOVE_FEET = 14;

/** How far a walk may lean off his facing before he turns, so a 45° diagonal doesn't flip him every frame. */
export const TURN_LEAN = 0.6;

export const EXIT_TAP_GRACE = 8;

/** How strong the sun shafts are where they are not the yard's: thin over the town's pale paving, heavy where they
 *  come down through the Deep Woods' canopy. */
export const AREA_RAYS: Partial<Record<TopdownArea, number>> = { city: 0.55, thicket: 1.4 };

export interface PropSpec {
  checkout?: { tx: number; ty: number };
  frame: string;
  frames: string[];
  x: number;
  y: number;
  ax: number;
  ay: number;
  w: number;
  h: number;
  /** Drawn scale: 1 for one-pixel-per-unit art, 0.5 for the large tree sheets. Positions and sizes are map units
   *  either way. */
  scale: number;
  tag?: string;
  blocks: [number, number][];
  sway?: { frame: string; amp: number; rustle: boolean };
  passable?: boolean;
  falls?: { top: number; height: number };
  atlas?: string;
  /** The piece of house furniture this is a picture of. */
  piece?: string;
  flat?: boolean;
  revival?: RevivalGate;
}

export interface AreaSpec {
  arrivals?: Record<string, Point>;
  name: TopdownArea;
  width: number;
  height: number;
  tile: number;
  frames: number;
  ground?: string;
  spawn: Point;
  props: PropSpec[];
  timber?: Timber<PropSpec>;
  npcs: { name: string; x: number; y: number }[];
  blocked: [number, number][];
  zones: { tag: string; x: number; y: number; w: number; h: number }[];
  exits: { to: TopdownArea; x: number; y: number; w: number; h: number; spawn: Point }[];
  indoor: boolean;
  lights: LightPoint[];
  emitters: Emitter[];
  ambient: AmbientSpec;
  water?: WaterSpec | null;
  animals?: AreaAnimal[];
}

export interface TopdownCallbacks extends StackAcresWorldCallbacks {
  onCityScale: (maxZoom: number | null) => number;
  /** He walked off the map with a hunt still going. */
  onHuntLeft: () => void;
  onWoodsLost: (charged: boolean) => void;
  onWoodsReach: (inReach: boolean) => void;
  ownsBinoculars: () => boolean;
  woodsWeapon: () => HuntingWeapon | undefined;
  onInputLocked: (locked: boolean) => void;
  onChoosingGear: (choosing: CastOut | null) => void;
}

export type Target =
  | { kind: "unit"; id: string; anchor: Point; face: Point }
  | { kind: "npc"; name: string; anchor: Point; face: Point }
  | { kind: "tag"; tag: string; buildingId?: string; anchor: Point; face: Point | null; reach?: Footprint }
  | { kind: "field"; anchor: Point; face: Point; world: WorldPoint }
  | { kind: "nothing" };

export interface UnitNode {
  sprite: Phaser.GameObjects.Image | Phaser.GameObjects.Sprite;
  signature: string;
}

export interface CastRun {
  bank: CastOut["bank"];
  spot: CastOut["spot"];
  day: number;
  rain: boolean;
  legend: boolean;
  hour: number;
  depth: FishingDepth;
  gear: FishingGear;
  phase: CastPhase;
  side: CastSide;
  options: CastOptions;
  at: TapPoint;
  power: number;
  chargeFrom: number | null;
  meter: { mark: HTMLDivElement; root: HTMLDivElement; fill: HTMLDivElement; hint: HTMLDivElement } | null;
  /** The float or net in flight and on the water. */
  bobber: Phaser.GameObjects.Image;
  /** Fishing line or the net’s handline. */
  line: Rope | null;
  slack: number;
  lineGfx: Phaser.GameObjects.Graphics;
  timer: Phaser.Time.TimerEvent | null;
  fish: Phaser.GameObjects.Image | null;
  drips: Phaser.Time.TimerEvent | null;
  /** The dark shape nosing round the float while he waits. */
  shadow: Phaser.GameObjects.Image | null;
  /** What to tell the shell when he puts the fish away. */
  onDone: (() => void) | null;
}

/** The City's river and harbour have sea fish. Inland banks share the lake pool. */
export function waterOf(area: TopdownArea): FishingWater {
  return area === "city" ? "harbour" : "lake";
}

/** The float, drawn once: a red top, a white band, a red foot and the stick through it. */
const FLOAT_ART = [
  "..k..",
  "..k..",
  ".krk.",
  "krork",
  "krrrk",
  "kwwwk",
  "kwwwk",
  ".krk.",
] as const;

const FLOAT_INK: Readonly<Record<string, string>> = { k: "#2a1420", r: "#e2483c", o: "#ff9a80", w: "#fff6e6" };

export function floatTexture(scene: Phaser.Scene): string {
  const key = "cast-float";
  if (scene.textures.exists(key)) return key;
  const texture = scene.textures.createCanvas(key, FLOAT_ART[0].length, FLOAT_ART.length);
  if (!texture) return key;
  FLOAT_ART.forEach((row, y) =>
    [...row].forEach((cell, x) => {
      if (cell === ".") return;
      texture.context.fillStyle = FLOAT_INK[cell];
      texture.context.fillRect(x, y, 1, 1);
    }),
  );
  texture.refresh();
  return key;
}

/** What the farm knows of an animal that changes how it looks or behaves on the map. */
export function factsOf(unit: StackAcresSceneUnit): ResidentFacts {
  return { hungry: unit.state === "hungry", ready: unit.state === "ready", tended: unit.tended ?? true, trust: unit.trust ?? 0, grown: unit.grown ?? 1, mother: unit.mother ?? null, coat: unit.coat ?? "plain", name: unit.name ?? "" };
}
