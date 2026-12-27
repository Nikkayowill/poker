import type { HerdMove } from "@/lib/stackacres/herd-settle";
import type { TalkSituation } from "@/lib/stackacres/talk/types";
import type { FencePiece } from "@/lib/stackacres/fences";
import type { NpcId } from "@/lib/stackacres/friendship";
import type { GymStationId } from "@/lib/stackacres/fitness";
import type { InstitutionId } from "@/lib/stackacres/institutions";
import type { RevivalStages } from "@/lib/stackacres/revival";
import type { PathPiece } from "@/lib/stackacres/cobblestone";
import type { Sprinkler, SprinklerKind } from "@/lib/stackacres/sprinklers";
import type { GuardDog } from "@/lib/stackacres/guard-dog";
import type { SmartIcon, SmartWorldTarget } from "@/lib/stackacres/smart-action";
import type { GreenhouseSite } from "@/lib/stackacres/greenhouse-site";
import type { EmpireBuildingKind, PlacedEmpireBuilding, Tile } from "@/lib/stackacres/empire-buildings";
import type { GroceryItemKind, GroceryPlacement } from "@/lib/stackacres/grocery-layout";
import type { RestaurantState } from "@/lib/stackacres/restaurant";
import type { CookStep } from "@/lib/stackacres/restaurant-cooking";
import type { RestaurantItemKind } from "@/lib/stackacres/restaurant-layout";
import type { Ref } from "react";
import type { StackAcresUnitSnapshot } from "@/lib/stackacres/units";
import type { StackAcresTool } from "@/lib/stackacres/tools";
import type { StackAcresCutter } from "@/lib/stackacres/cutters";
import type { HiddenZoneId } from "@/lib/stackacres/secrets";
import type { MapPin } from "@/lib/stackacres/map-layout";
import type { MapPlaceId } from "@/lib/stackacres/map-places";
import type { TownBuyerId } from "@/lib/stackacres/town-buyers";
import type { QuestPlaceId } from "@/lib/stackacres/story/places";
import type { ZoneId } from "@/lib/stackacres/zones";
import type { StackAcresStock } from "@/lib/stackacres/catalogue";
import type { TravelerId } from "@/lib/stackacres/story/travelers";
import type { FishSpecies } from "@/lib/stackacres/fishing";
import type { HuntingWeapon, QuarrySpecies } from "@/lib/stackacres/hunting";
import type { PainterName } from "./stackacres-art";
import type { WorldPoint } from "@/lib/stackacres/world";
import type { SoilTile } from "@/lib/stackacres/soil";
import type { WoodNodeSnapshot } from "@/lib/stackacres/wood";
import type { StoneNodeSnapshot } from "@/lib/stackacres/stone-nodes";
import type { ForageNodeSnapshot } from "@/lib/stackacres/forage";
import type { LandObstacleSnapshot } from "@/lib/stackacres/land-clearing";
import type { Facing } from "@/lib/stackacres/hoes";

/**
 * What the farm shell (stackacres-farm.tsx) hands the map under it, and what it
 * can ask of that map. The top-down world (../stackacres-td/topdown-world.tsx)
 * implements it; parts it doesn't draw yet are named no-ops there.
 */

export interface StackAcresSceneUnit {
  id: string;
  stock: StackAcresStock;
  state: "working" | "hungry" | "dry" | "ready" | "mucked";
  /** 0..1 while working, 1 once ready, null while mucked. */
  progress: number | null;
  /** True once bought outright with Gold -- drawn no differently, kept only
   *  because it is part of what makes a unit's own picture change (see
   *  `signatureOf`), the same way it was on the old cell. */
  permanent: boolean;
  /** The crop's fixed planting slot, the only thing that puts it on a tile at
   *  all (see `CropPlacement.slot`). Null for livestock, for a Greenhouse
   *  crop, and for a crop sown before soil tiers shipped -- any of which
   *  scatters off the lattice instead of standing on a bed. */
  soilSlot?: number | null;
  /** Set when this crop is standing in the built Greenhouse rather than out
   *  on the meadow's own soil. Always paired with a null `soilSlot` (see
   *  `assignSoilSlot`'s early return for it), which is what scatters it
   *  inside its own zone instead of landing on top of a real meadow crop. */
  housedIn?: "greenhouse" | null;
  /** Seed waiting for its first water; drawn as a sown heap. See
   *  `StackAcresUnitSnapshot.seed`. */
  seed: boolean;
  /** Sheep and cattle: the Homestead map square the animal was set down on
   *  (lib/stackacres/herd.ts), or null/absent when it has not been placed. */
  mapTx?: number | null;
  mapTy?: number | null;
  /** Away for the night (lib/stackacres/herd-risk.ts): not standing on its square, so not drawn. */
  away?: "wandered" | "predator" | null;
  /** Livestock: looked in on today, and how many days running (lib/stackacres/barn.ts). They only change how the
   *  animal behaves on the map. Absent reads as looked after, by nobody in particular. */
  tended?: boolean;
  trust?: number;
}

/** Where a tap landed, in CSS pixels relative to the canvas host -- which is
 *  also the box every DOM overlay on this screen is positioned in, so the
 *  shell can drop a menu or a label straight onto these numbers. */
export interface TapPoint {
  x: number;
  y: number;
}

/**
 * A square the farmer is standing on with the belt's tool in hand
 * (lib/stackacres/toolbelt.ts). The map reports where he is; the shell asks the
 * belt what the held tool does there, so the map still knows nothing about what
 * anything costs or yields.
 */
export interface UseSquare {
  /** The Crop Fields bed under his feet, or null anywhere off the field. */
  tile: { tx: number; ty: number } | null;
  /** The crop on that bed, or the nearest animal he walked up to. */
  unitId: string | null;
  /** Where to float a line, in the same CSS-pixel box every overlay uses. */
  at: TapPoint;
  /** True while the Use key is held down and he is walking a row, false for a single press or a tap. */
  stroke: boolean;
  /** A mouse click: a tool picked by hand is used as it is, not swapped for the Smart Action's. */
  picked?: boolean;
  /** Which way he is facing, which is the way a hoe row runs (lib/stackacres/hoes.ts). */
  facing?: Facing;
  /** A tap on Homestead ground that can't take a bed. He just walks there; the shell only
   *  says why when the tool held works beds (the hoe, the seed pouch, the fence). */
  bare?: boolean;
  /** Set when the Use key was held long enough to show the row, then let go: work the whole row ahead. */
  row?: boolean;
  /** A person, counter, tree, rock or bush in front of him that is not a bed (lib/stackacres/smart-action.ts). */
  world?: SmartWorldTarget | null;
}

/** What stands in front of him, said by the map when his tile, his facing or an action changes. */
export interface FrontProbe {
  square: UseSquare;
  world: SmartWorldTarget | null;
}

/**
 * One fishing fight, as the shell asks for it.
 *
 * `species` picks the profile the gauge plays at -- how short the bar is and
 * how hard the fish darts -- and nothing else. It is NOT the catch: which
 * fish a landed cast gives is rolled server-side inside `catch-fish`, which
 * is why the copy fields exist and why the shell passes a species-free line
 * (see `rollGaugeDifficulty` in lib/stackacres/fishing-gauge.ts).
 */
export interface FishingGaugeRequest {
  readonly species: FishSpecies;
  /** Heading on the gauge panel. */
  readonly title?: string;
  /** Hint under the gauge once the fish is landed. */
  readonly landedHint?: string;
  /** The farmer's Fishing level, which lengthens the capture bar a little. */
  readonly fishingLevel?: number;
  readonly onLanded?: () => void;
  readonly onEscaped?: () => void;
  readonly onClosed?: () => void;
}

/** How a shot went, as the browser saw it. The server replays the timing and decides. */
export interface HuntShotReport {
  /** Milliseconds after the ring opened that the finger came up. */
  readonly releaseMs: number;
  /** Milliseconds after the ring opened that the hold began, or null if it never did. */
  readonly holdStartMs: number | null;
  readonly zone: "prime" | "clean" | "early" | "late";
}

/**
 * One hunt, played on the open map, as the shell asks for it.
 *
 * Everything here is what the SERVER turned up (`start-hunt`): the animal,
 * the seed the ring sways on, the Hunting level. The map draws and plays it
 * and reports only what the player did. It decides nothing: whether a shot
 * counts, and what it brings home, is replayed and rolled server-side inside
 * `take-shot`.
 *
 * `weapon` is the real progression input: the Hunting Bow until the farmer's
 * Hunting level reaches `LONGBOW_HUNTING_LEVEL`, the Longbow after (see
 * `bestWeapon` in lib/stackacres/hunting.ts).
 */
export interface HuntScopeRequest {
  readonly species: QuarrySpecies;
  readonly weapon: HuntingWeapon;
  readonly level: number;
  /** Assist mode: a wider green band, no prime cut. */
  readonly assist: boolean;
  readonly seed: number;
  /** The shot was taken, clean or not. */
  readonly onShot?: (report: HuntShotReport) => void;
  /** The animal was startled off before a shot, or the player gave up. */
  readonly onLost?: () => void;
  readonly onClosed?: () => void;
}

/** How a fight ended, as the map needs to act it out. */
export type FishingCastOutcome = "landed" | "escaped";

/** The fish a landed cast gave, as the server rolled it, and its name for "+1 Trout". */
export interface RevealedFish {
  readonly species: FishSpecies;
  readonly noun: string;
}


/** One flag per traveler: has their unlock been met yet. Read straight off
 *  `StackAcresStoryView.travelers[id].unlocked`, so the scene never keeps
 *  its own copy of the rule. */
export type TravelerUnlocks = Readonly<Record<TravelerId, boolean>>;

export type FarmerAction = "water" | "harvest" | "hoe" | "plant" | "fence";

/** Who an emote bubble pops up over: the farmer, or a person on the map by their rig name. */
export type EmoteTarget = "farmer" | "ray" | TravelerId | NpcId;
/** Stardew's emote set is the reference; each is a small icon bubble in the common atlas. */
export type EmoteKind = "heart" | "exclaim" | "question" | "note" | "sleep" | "sweat" | "sparkle";

export interface StackAcresWorldApi {
  zoomBy: (factor: number) => void;
  recenter: () => void;
  /** Where the farmer is for the map's pin. */
  mapPin: () => MapPin | null;
  /** Which map place the farmer is standing in right now. */
  currentPlace: () => MapPlaceId;
  /** The map square under the farmer's feet, in the area he is in. */
  farmerTile: () => Tile | null;
  /** Puts the farmer just inside the Lantern Lounge's door, for a return from a card table. */
  enterLounge: () => Promise<void>;
  enterKitchen: (state: RestaurantState) => void;
  /** The squash-and-stretch a tapped unit answers with, before the network
   *  has said anything at all. */
  popUnit: (unitId: string) => void;
  /** A ripe crop is picked: it comes out of the ground and hops into the
   *  farmer's hands. Called just before the collect goes out. */
  pullCrop: (unitId: string) => void;
  /** Critical Harvest Cascade: the same gold-burst `celebrate` triggers for a
   *  solo unit, fanned out across several units with a stagger between each
   *  so a chain reads as a chain. See stackacres-scene.ts's own method. */
  celebrateCascade: (unitIds: string[]) => void;
  /**
   * The extra beat a LUCKY harvest gets: the crit flash (micro shake, gold
   * wash, "CRIT! x2" springing up over the unit) and a burst of deep-gold
   * sparks at its base.
   *
   * Pushed from the shell rather than fired inside the scene alongside the
   * ordinary harvest burst, because only the settlement response knows whether
   * the roll actually hit -- the crit is rolled server-side inside the guarded
   * write (see lib/stackacres/equipment.ts's `rollHarvestCrit`), so there is
   * nothing local to predict it from.
   *
   * `multiplier` is the TOTAL payout multiple (`1 + critBonus`), not the bonus
   * alone -- see `critFlashLabel` in lib/stackacres/juice.ts.
   */
  celebrateCrit: (unitId: string, multiplier: number) => void;
  /** Walks the farmer to a traveler, or to the door of the building they are in. Null when they
   *  can't be reached from the map he is on. */
  walkToPerson: (name: string) => "here" | "inside" | null;
  /** Starts a conversation with someone on the map (lib/stackacres/talk/), as if the farmer had tapped them. False when they aren't on this map, so the page can answer another way. */
  startTalk: (name: string) => boolean;
  /** Earl walks to the beds his last chores pass worked and acts each one out (lib/stackacres/hired-hand.ts). */
  handChores: (jobs: { unitId: string; kind: "water" | "harvest" }[]) => void;
  /** The farmer acts out a water, harvest, hoe or planting drop where he stands. */
  farmerAction: (action: FarmerAction, impact?: TapPoint) => void;
  /** A better hoe's row landing: dust ripples down the beds after the first, and a hoe gives the ground a small shake. */
  /** The Smart Action press for a person, counter, tree, rock or bush in front of him. */
  useFront: () => void;
  rowImpact: (tiles: readonly { tx: number; ty: number }[], kind: "hoe" | "plant" | "water") => void;
  /** Draw the farmer from a sheet baked from the player's look, or the shipped sheet with null. */
  setFarmerSheet: (image: HTMLImageElement | null) => void;
  /** A small emote bubble over someone's head for a moment: a heart when a gift lands, a note when a
   *  traveler's story moves on. Nothing happens when that person isn't on the map the player is looking at. */
  emote: (who: EmoteTarget, kind: EmoteKind) => void;
  /** The Gym's equipment moves for a few seconds after a session at this station. */
  gymSession: (station: GymStationId) => void;
  /** A swing at a tree, boulder or clearing target landed: its health bar and a falling piece. `left` is health out of `total`. */
  swingHit: (tag: string, left: number, total: number, item: "wood" | "stone") => void;
  /**
   * Puts the fishing gauge up over the map: the skill half of a cast (see
   * lib/stackacres/fishing-gauge.ts). The world owns it because the gauge is
   * a Phaser scene layered on the same game, and the world is what holds
   * that game.
   *
   * The shell decides what each outcome MEANS -- landing one is what sends
   * `catch-fish` -- so this only reports which way the fight went. Exactly
   * one of `onLanded`/`onEscaped` fires, always followed by `onClosed`, and
   * `onClosed` fires on its own if there is no map to fight on.
   */
  startFishingGauge: (request: FishingGaugeRequest) => void;
  /**
   * Starts a stalk on the open map: the skill half is proximity and
   * patience, not a minigame overlay (see lib/stackacres/hunt-proximity.ts).
   * The world owns it for the same reason it owns the fishing gauge -- the
   * floating alert gauge is a Phaser scene layered on the same game, and the
   * world is what holds that game and the farmer's live position.
   *
   * The shell decides what each outcome MEANS -- a shot is what sends
   * `take-shot` -- so this only reports which way the stalk went. Exactly
   * one of `onShot`/`onLost` fires, always followed by `onClosed`, and
   * `onClosed` fires on its own if there is no map to stalk on.
   */
  startHuntScope: (request: HuntScopeRequest) => void;
  /**
   * Rounding up the herd on foot (lib/stackacres/herd-mind.ts). Starts moving every animal set down on the map
   * he is on and answers how many that is; the bell calls the ones that trust him; `settleMoves` reads the free
   * square nearest each one, for `settle-herd`; ending it lets go, and sends anyone not settled back.
   */
  startRoundUp: () => number;
  ringBell: () => void;
  /** How many of them are bunched together, of how many are being moved. */
  roundUpCount: () => { together: number; total: number };
  settleMoves: () => HerdMove[];
  endRoundUp: (settled: readonly string[]) => void;
  /** An animal hops, with a heart when it was looked after. */
  animalReact: (unitId: string, cue: "love" | null) => void;
  endHunt: () => void;
  /**
   * Hands the gauge's answer back to the map, so the farmer can act it out:
   * landed keeps him on a bent rod until `revealCatch`, escaped snaps the rod
   * back on a slack line and takes the input lock the cast put on off.
   *
   * The shell calls this from the same `onLanded`/`onEscaped` it already had
   * -- it has to be told, because the fight happens in a separate Phaser scene
   * that knows nothing about the farmer standing underneath it (see
   * fishing-gauge-scene.ts's own header on why it is its own scene).
   */
  endFishingCast: (outcome: FishingCastOutcome) => void;
  /**
   * After a landed fight, once `catch-fish` has answered and the gauge is
   * off the screen: the fish jumps out of the water into the farmer's hands
   * and he holds it up with "+1 Trout" over it. Null when there is no fish
   * after all (the request failed), and the line comes in empty. Either way
   * this is what gives him back after a landed fight.
   */
  revealCatch: (fish: RevealedFish | null) => void;
  /** A line of text that lifts off the tap and fades -- the reward, or the
   *  reason there wasn't one. */
  floatAt: (at: TapPoint, text: string, tone: "gain" | "deny" | "hint", icon?: PainterName) => void;
  /** Shows or hides each traveler as their own unlock is met -- nobody
   *  stands on the farm before that. Same "push, never rebuild" contract as
   *  `setSoil`: called with the full eleven-entry record whenever the
   *  story view changes, a no-op where nothing flipped. */
  setTravelerUnlocks: (unlocked: TravelerUnlocks) => void;
  /** Placed soil beds (lib/stackacres/soil.ts), passed straight through to
   *  the scene's own methods of the same name -- see stackacres-scene.ts's
   *  "the seam the shop will arrive through" section for what each does.
   *  Exposed here for the same reason `popUnit`/`floatAt` are: the shell
   *  drives these off a server response landing, not off a prop the scene
   *  must always reflect. */
  soilTiles: () => SoilTile[];
  setSoil: (tiles: readonly SoilTile[]) => void;
  placeSoilAt: (x: number, y: number) => boolean;
  removeSoilAt: (x: number, y: number) => boolean;
  /** Outlines the tile a pending bed will actually land on, snapped through
   *  the same `soilTileAt` the placement uses. `null` clears it. Pushed from
   *  the shell because the shell owns the radial menu the preview belongs
   *  to -- the scene has no idea a ring is open. */
  previewSoilAt: (world: WorldPoint | null) => void;
  /** Replays a tap's own hit-test chain against a point that never actually
   *  reached the canvas -- see StackAcresScene's own `tapAt` for why the
   *  seed menu's dismissal scrim needs this. `clientX`/`clientY` are CSS
   *  pixels, the same space a `PointerEvent` carries. */
  tapAt: (clientX: number, clientY: number) => void;
  /** A world point as pixels inside the field, for pointing a drag tool at a
   *  fixed spot. Null until the scene has booted. */
  fieldPointFor: (x: number, y: number) => TapPoint | null;
  /**
   * Goes to sleep in the bed: a sleepy bubble, a fade to black, `whileDark`
   * (the shell moves the clock and asks the server), then the room fades back
   * up in morning light. Input waits for the whole of it. Resolves once the
   * view is back; with no map to fade, it just runs `whileDark`.
   */
  sleep: (whileDark: () => Promise<void> | void) => Promise<void>;
}

/** A building being placed: where it would stand, and whether it may. */
export interface BuildGhost {
  kind: EmpireBuildingKind;
  tx: number;
  ty: number;
  ok: boolean;
}

/** The Greenhouse being placed on the Homestead: where its plan would stand, and whether it may. */
export interface GreenhouseGhost extends GreenhouseSite {
  ok: boolean;
}

/** A fixture or piece of decor being placed in the grocery: where it would stand, and whether it may. */
export interface GroceryGhost {
  kind: GroceryItemKind;
  tx: number;
  ty: number;
  ok: boolean;
}

/** The grocery as its owner has it, for the room to draw and its people to work. */
export interface GroceryScene {
  layout: readonly GroceryPlacement[];
  staff: readonly string[];
}

/** A piece of furniture being placed in the restaurant: where it would stand, and whether it may. */
export interface RestaurantGhost {
  id: string;
  kind: RestaurantItemKind;
  tx: number;
  ty: number;
  ok: boolean;
}

/** What the farmer walked up to at the restaurant: the board out front while it's for sale, or something inside. */
export type RestaurantTap = "bakery" | "sign" | "desk" | "fridge" | CookStep | { seat: string };

/** A townsperson's line to the farmer: their card in the dialog dock, for `ms`. */
export interface TownTalk {
  name: string;
  text: string;
  ms: number;
}

/** The things the farmer can say to someone he has stopped, shown on that person's card in the dock. */
export interface TownTalkChoices {
  name: string;
  choices: readonly { label: string; pick: () => void }[];
}

export interface StackAcresWorldProps {
  /** Reads the open save, "slot:generation", after the map mounts. */
  getSaveKey: () => string | null;
  units: StackAcresUnitSnapshot[];
  /** The choppable trees, so a felled one is gone from its spot until it regrows. */
  woodNodes: readonly WoodNodeSnapshot[];
  /** The Mine's boulders, so a mined-out one is gone from its spot until it re-forms. */
  stoneNodes: readonly StoneNodeSnapshot[];
  /** The Homestead's forage bushes, so a picked one shows as a bare stub
   *  until its seed heads come back. */
  forageNodes: readonly ForageNodeSnapshot[];
  /** What is still standing on land being cleared, so a felled obstacle
   *  disappears and an emptied sector stops being overgrown. */
  landObstacles: readonly LandObstacleSnapshot[];
  /** Every fence piece the farm has put up, by Homestead map square (lib/stackacres/fences.ts). */
  fences: readonly FencePiece[];
  /** Every sprinkler the farm has put up, by soil square (lib/stackacres/sprinklers.ts). */
  sprinklers: readonly Sprinkler[];
  /** Every cobblestone path piece the farm has laid, by map square (lib/stackacres/cobblestone.ts). */
  paths: readonly PathPiece[];
  /** The guard dogs standing on the Homestead, by map square (lib/stackacres/guard-dog.ts). */
  guardDogs: readonly GuardDog[];
  ownsCat?: boolean;
  /** The buildings standing on the Far Field (lib/stackacres/empire-buildings.ts). */
  empireBuildings: readonly PlacedEmpireBuilding[];
  /** Placing a building: taps pick a square (`onBuildTap`) instead of walking the farmer there. */
  buildMode: boolean;
  /** The building being placed, drawn see-through over green or red squares, or null. */
  buildGhost: BuildGhost | null;
  onBuildTap: (tile: Tile) => void;
  /** The grocery as its owner has it, or null for the store as it was built, crew and all. */
  grocery: GroceryScene | null;
  /** The fixture or decor being placed in the grocery, drawn see-through over green or red squares, or null. */
  groceryGhost: GroceryGhost | null;
  /** The farmer walked up to the grocery's Help Wanted board. */
  onJobBoardTap: () => void;
  /** The farmer walked up to the grocery manager's desk. */
  onStoreDeskTap: () => void;
  /** A finger landed on someone working at the grocery or the restaurant. */
  onStaffTap: (name: string, at: TapPoint) => void;
  /** The restaurant as the server last sent it, or null until the player owns it, which keeps its door shut. */
  restaurant: RestaurantState | null;
  /** The furniture being placed in the restaurant, or null. */
  restaurantGhost: RestaurantGhost | null;
  onRestaurantTap: (what: RestaurantTap) => void;
  /** The City's inn opens the enterable Card Hall / Lounge. */
  onLoungeDoorTap: () => void;
  onLoungeCardTableTap: () => void;
  /** The Market is still Marlowe's to sell: the server has answered and the player does not own it. False until it has. */
  marketForSale: boolean;
  /** Ray's letter still lies on the step by the front door (lib/stackacres/first-days.ts). */
  rayLetter: boolean;
  /** The last supply bus left short, so the town's shelves are bare. */
  shelvesBare: boolean;
  /** A mill is actively grinding, so the windmill's blades may turn. */
  millRunning: boolean;
  /** Today is a rainy day: rain falls on the outdoor maps. */
  rainy: boolean;
  /** The farm days around today that are rainy (yesterday, today, tomorrow at most), so the
   *  townsfolk can keep their rain routines. */
  rainyDays: readonly number[];
  /** Earl, the hired hand, works this farm, so he is on the Homestead. */
  handHired: boolean;
  /** Where the Greenhouse stands, or null while the farm has none. */
  greenhouse: GreenhouseSite | null;
  /** The Greenhouse being placed, drawn see-through over green or red squares, or null. */
  greenhouseGhost: GreenhouseGhost | null;
  tool: StackAcresTool;
  /** Fired once, by nonce, to trigger the gold-burst effect on one unit --
   *  the client-side twin of a confirmed collect. */
  celebrate: { unitId: string; nonce: number } | null;
  onReady: () => void;
  /** What the Smart Action button will do, so the key beside the thumb stick names the job. */
  useKeyLabel: string;
  /** One word and one picture for that job. */
  useKeyWord: string;
  useKeyIcon: SmartIcon | null;
  /** Nothing to do on the square in front: the key stands down (unless a hunt or a held press needs it). */
  useKeyIdle: boolean;
  /** The map's say on what is in front of him, only when his tile, his facing or an action changes. */
  onFront: (probe: FrontProbe | null) => void;
  /** Mark the square in front: the shell has something to do there. */
  smartLit: boolean;
  /** The belt is holding the rod: the Use key walks him out on the dock and casts. */
  rodHeld: boolean;
  /** He walked up to the dock, or away from it. The belt grows a rod and a bait slot while he is there. */
  onNearWater: (near: boolean) => void;
  /**
   * The farmer is standing on a square with a belt tool in hand: either he
   * walked to a tapped one and arrived, or the Use key fired on the one under
   * his feet. This is how watering, sowing, hoeing and picking all reach the
   * shell now; it replaced the drag tokens and the seed ring.
   */
  onUseSquare: (square: UseSquare) => void;
  /** A number key picked belt slot `slot`, counted from 1. */
  onToolKey: (slot: number) => void;
  /** Right click or Escape: put away whatever is half started. */
  onCancel: () => void;
  /** The Use key has been held long enough to show a row (the square in front), or was let go or walked off (null). */
  onUseCharge: (square: UseSquare | null) => void;
  /** The belt holds the hoe or seeds and the farm owns a better hoe, so a held Use key charges a row. */
  hoeChargeable: boolean;
  /** The beds a held press will work, drawn green until it is let go. */
  workPreview: readonly { tx: number; ty: number }[];
  /** The sprinkler on the belt, or null: the beds it would water are shaded round the square he faces. */
  sprinklerPreview: SprinklerKind | null;
  /** A finger landed on this district's fenced ground, on nothing in
   *  particular -- an offer to seed something there. `world` is the same
   *  point in world units, alongside the CSS-pixel `at` -- see
   *  StackAcresSceneCallbacks.onGroundTap's own doc for why both travel. */
  onGroundTap: (zone: ZoneId, at: TapPoint, world: WorldPoint) => void;
  /** A hold-tap relocation landed: the bed group touching `(tx, ty)` should
   *  move so that tile lands on `(toTx, toTy)`. See
   *  StackAcresSceneCallbacks.onSoilMoveCommitted's own doc. */
  onSoilMoveCommitted?: (tx: number, ty: number, toTx: number, toTy: number) => void;
  /** A finger landed on the barn -- Ray's Supply Store's own entryway. */
  onBarnTap: () => void;
  /** A finger landed on Cora, who sells seed at the city market. */
  onSeedSellerTap: () => void;
  /** A finger landed on one of the City's buyers (lib/stackacres/town-buyers.ts). */
  onTownBuyerTap: (buyer: TownBuyerId) => void;
  /** A finger landed on the Market's owner or one of his men (lib/stackacres/market-deal.ts). */
  onMarketOwnerTap: () => void;
  /** A townsperson said something to the farmer: as he came near, or answering him. */
  onTownTalk: (talk: TownTalk) => void;
  /** The farmer stopped someone and can chat with them, or null once that is over. */
  onTownChoices: (open: TownTalkChoices | null) => void;
  /** How far each Town Revival institution has been restored: what the City shows and how townsfolk spend their day. */
  revival: RevivalStages;
  /** A City building that stands for a Town Revival institution was tapped (lib/stackacres/revival.ts). */
  onHomeTap?: (home: import("@/lib/stackacres/housing").CityHome) => void;
  onRevivalTap: (institution: InstitutionId) => void;
  onGymTap: (station: GymStationId, at: TapPoint) => void;
  /** "Give a gift" was picked on someone's card: open the gift picker for them. */
  onGiftTo: (npc: NpcId) => void;
  /** What is true of the farm when he stops someone to talk: weather, repairs, deliveries, his bag, the friendship. */
  talkSituation: (npc: string) => TalkSituation;
  /** A finger landed on the supply bus at either the Homestead loading road or Town Square. */
  onSupplyBusTap: (area: "homestead" | "city") => void;
  /** A finger landed on the signpost, the Town Board's entryway now that
   *  the places list is gone. */
  onSignpostTap: () => void;
  /** Ray's letter on the doorstep was tapped. */
  onRayLetterTap: () => void;
  /** The workbench inside the workshop was tapped: the Workshop's recipes. */
  onWorkshopTap: () => void;
  /** A finger landed on the yard's well. Fills the watering can. */
  onWellTap: (at: TapPoint) => void;
  /**
   * A fish has taken the line: the shell's cue to open the gauge.
   *
   * NOT the tap on the dock. The map owns the whole cast -- walking out to the
   * water, the swing, the wait for a bite -- and only calls this once there is
   * something to fight, so a cast the player backs out of never reaches the
   * shell at all. `at` is where the bobber is sitting, which is where the
   * cast's own lines belong. `castPower` is the power bar the cast was thrown
   * on, 0 to 1: how far out it landed, which `catch-fish` rolls against.
   * See scene.ts's `beginCast`.
   */
  onDockTap: (at: TapPoint, castPower: number) => void;
  /** A finger landed on the Deep Woods' brush -- the entryway to a hunt, the
   *  way the dock is the entryway to a cast. The shell asks the server what
   *  the woods turn up; the map only reports the tap. */
  onThicketTap: (at: TapPoint) => void;
  /** A finger landed on one of the Homestead's own choppable trees (see
   *  lib/stackacres/tree-nodes.ts). The farmer is already swinging his axe at
   *  it, and the shell sends the swing; a tree still growing back never gets
   *  here, the map says so itself. */
  onTreeTap: (nodeId: string, at: TapPoint) => void;
  /** Whether he has the energy for a swing that costs it: the axe, and any
   *  swing on land being cleared. False once the shell has said why. Asked
   *  before the swing, so a tired farmer never swings at nothing. */
  maySwing: (at: TapPoint) => boolean;
  /** A finger landed on one of the Mine's three tagged boulders (see
   *  lib/stackacres/stone-nodes.ts). A pick swing, same split as `onTreeTap`. */
  onStoneTap: (nodeId: string, at: TapPoint) => void;
  /** A finger landed on one of the Homestead's four forage bushes (see
   *  lib/stackacres/forage.ts). The shell sends the pick straight off. */
  onForageTap: (nodeId: string, at: TapPoint) => void;
  /** A finger landed on something standing on land still being cleared (see
   *  lib/stackacres/land-clearing.ts). An axe or pick swing, same split as
   *  `onTreeTap`. */
  onLandTap: (obstacleId: string, at: TapPoint) => void;
  /** A finger landed on the Greenhouse's own footprint: the shell's cue to
   *  open its panel, which shows either the build screen or the slots. */
  onGreenhouseTap: () => void;
  /** A finger landed on Ray himself, not the barn behind him --
   *  see stackacres-farm.tsx's `onWorldRayTap`. */
  onRayTap: (at: TapPoint) => void;
  /** A finger landed on the player's house. Opens the house panel (the
   *  kitchen), never anything of Ray's -- see stackacres-farm.tsx's `onWorldHouseTap`. */
  onHouseTap: (at: TapPoint) => void;
  /** The farmer walked up to the bed in the farmhouse. The shell decides
   *  whether it is late enough to sleep. */
  onBedTap: (at: TapPoint) => void;
  /** The farm clock's game hour right now (lib/stackacres/clock.ts). The map
   *  reads it for its light, its critters and who is sleepy. */
  clockHour: () => number;
  /** The farm clock's game day number (lib/stackacres/clock.ts): the people on
   *  their rounds keep a slightly different day each day. */
  clockDay: () => number;
  /** The farm's own time in ms (the server's now plus this farm's offset), which the restaurant's shifts keep. */
  farmNow: () => number;
  /** The looking-glass in the farmhouse: the shell opens the wardrobe. */
  onMirrorTap: () => void;
  /** A finger landed on one of the eleven story travelers (see
   *  lib/stackacres/story/placement.ts). `at` is the point over their head,
   *  where the dialogue bubble hangs; see stackacres-farm.tsx's
   *  `onWorldTravelerTap`. */
  onTravelerTap: (traveler: TravelerId, at: TapPoint) => void;
  /** A finger landed on one of the three hidden discovery spots (see
   *  lib/stackacres/secrets.ts's `HIDDEN_ZONES`). The scene has already fired
   *  its own local `secretDiscoveryPuff` by the time this callback runs. */
  onSecretZoneTap: (zoneId: HiddenZoneId, at: TapPoint) => void;
  /** A finger landed on a quest's own named spot (see
   *  lib/stackacres/story/places.ts's `QUEST_PLACES`) -- a "go to X" quest
   *  objective's whole job. Unlike `onSecretZoneTap` there is nothing to
   *  discover here, only a visit to record. */
  onQuestPlaceTap: (placeId: QuestPlaceId, at: TapPoint) => void;
  /** The camera moved, so anything the shell pinned to a screen position is
   *  now pointing at the wrong part of the world. */
  onViewMoved: () => void;
  /** The farmer went through a door or a gate and arrived somewhere: its name, for a tag on the HUD. */
  onPlaceEntered: (name: string) => void;
  /** The cutter in hand, which sets the mow swathe and how long it stays cut. */
  cutter: StackAcresCutter;
  /** How much wider than the arrival window the camera frames a district --
   *  `HUD_VIEW_EXPANSION` while the signpost rail is collapsed into the
   *  compass quick-nav, 1 otherwise. */
  viewExpansion: number;
  /** Placed soil beds, ALREADY merged with the starter pair -- the shell owns
   *  that merge (see stackacres-farm.tsx's `applyResponse`), this component
   *  only ever pushes what it is handed straight into the scene, the same
   *  "push, never rebuild" contract `sectors` above already follows. */
  soilTiles: readonly SoilTile[];
  api: Ref<StackAcresWorldApi | null>;
}
