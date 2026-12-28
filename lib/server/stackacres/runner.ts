import "server-only";

/**
 * Runs one action at most once per intent key and reads a farm. The actions route calls only these.
 */

import type { StackAcresShipment } from "@/lib/stackacres/sale-barn";
import type { KeepsakeId, NpcId } from "@/lib/stackacres/friendship";
import type { ClearingGround } from "@/lib/stackacres/land-clearing";
import type { MachineRawItem } from "@/lib/stackacres/machine-items";
import type { Bite } from "@/lib/stackacres/fishing";
import type { HuntStarted, ShotOutcome } from "@/lib/stackacres/hunt-types";
import type { HuntingWeapon } from "@/lib/stackacres/hunting";
import type { WoodNodeId } from "@/lib/stackacres/tree-nodes";
import type { GymStationId } from "@/lib/stackacres/fitness";
import type { ForageNodeId } from "@/lib/stackacres/forage";
import type { TravelerId } from "@/lib/stackacres/story/travelers";
import type { StoryItemId } from "@/lib/stackacres/story/items";
import type { StackAcresCrop } from "@/lib/stackacres/catalogue";
import { ensureProfile } from "../profile-store";
import { claimStackAcresIntent, completeStackAcresIntent, releaseStackAcresIntent } from "../stackacres-intent-store";
import { readStackAcresRevision } from "../stackacres-revision-store";
import { listStackAcresMachines, listStackAcresUnits, readStackAcresSecretLedgerQty } from "../stackacres-store";
import { STARTER_SEEDS_LEDGER_KEY } from "@/lib/stackacres/starter-seeds";
import { farmBoardFacts, storeFarmBoardBeforeAction } from "../stackacres-farm-board-service";
import { readStackAcresSeedStock } from "../stackacres-seed-store";
import { storeSupplyBusBeforeAction } from "../stackacres-supply-bus-service";
import { readStackAcresClockOffset } from "../stackacres-clock-store";
import { readGrocery } from "../stackacres-grocery-store";
import {
  bumpRevisionOnce,
  busFarmFor,
  revisionScope,
  type RevisionScope,
  StackAcresRequestError,
  type StackAcresView,
  view,
} from "./core";

export type StackAcresActionResult = StackAcresView & {
  harvest?: unknown;
  groceryPaid?: number;
  groceryToLoan?: number;
  loungePaid?: number;
  restaurantPaid?: number;
  cooked?: { score: number };
  shipped?: StackAcresShipment;
  discovery?: unknown;
  gift?: {
    npc: NpcId;
    points: number;
    outcome: "gifted" | "already-gifted-today" | "insufficient-item";
    grantedKeepsake: KeepsakeId | null;
  };
  vatCollected?: {
    quantity: number;
    tier: 1 | 2 | 3;
    stars: 1 | 2 | 3;
    multiplier: number;
    gold: number;
  };
  landCleared?: {
    obstacleId: string;
    ground: ClearingGround;
    item: MachineRawItem | null;
    quantity: number;
    cleared: boolean;
    sectorOpened: boolean;
  } | null;
  fishCaught?: Bite & { news: "new" | "record" | null };
  fed?: { toast: string };
  cared?: {
    unitId: string;
    name: string;
    streak: number;
    bonus: number;
    gift: { servings: number; line: string } | null;
  };
  /** Set by `nameStackAcresAnimalFor`: what the animal is called now. */
  named?: { unitId: string; name: string };
  /** Set by `pairStackAcresAnimalsFor`: who was paired, and the farm days until their young one is due. */
  paired?: { unitId: string; withId: string; names: [string, string]; days: number };
  /** Set by `welcomeStackAcresYoungFor`: the new arrival. */
  born?: { unitId: string; parentId: string };
  /** Set by `settleStackAcresHerd`: who was settled, how many of them that was today's visit for, and Ray's gift if it earned one. */
  herdSettled?: { unitIds: string[]; tended: number; gift: { servings: number; line: string } | null };
  /** Set by `startStackAcresHunt` to the animal the woods turned up. The
   *  browser plays the stalk against exactly this and nothing else. */
  huntStarted?: HuntStarted;
  shot?: ShotOutcome;
  boughtTag?: true;
  boughtWeapon?: HuntingWeapon;
  woodChopped?: { nodeId: WoodNodeId; quantity: number; felled: boolean } | null;
  stoneMined?: { landed: boolean; broke: boolean; amount: number };
  workedOut?: { station: GymStationId; xp: number; level: number; leveledUp: boolean };
  foraged?: { nodeId: ForageNodeId; berries: number; energy: number } | null;
  storyResult?: {
    traveler: TravelerId;
    outcome: "met" | "already-met" | "advanced" | "completed" | "reward-required" | "quest-locked";
    granted: readonly StoryItemId[];
    seeds?: { crop: StackAcresCrop; quantity: number };
  };
};

/**
 * Every key a view carries. A full Record, so a new view field does not compile until listed here and can never be
 * stored in a replay.
 */
const VIEW_KEYS: ReadonlySet<string> = new Set(
  Object.keys({
    units: true,
    herd: true,
    profile: true,
    feed: true,
    water: true,
    energy: true,
    rainy: true,
    rainyDays: true,
    capacity: true,
    sectors: true,
    upkeep: true,
    tool: true,
    axe: true,
    cutters: true,
    wheatPlots: true,
    machines: true,
    inventory: true,
    contract: true,
    community: true,
    revival: true,
    cityHomes: true,
    rentDueMs: true,
    influence: true,
    secrets: true,
    secretDonations: true,
    greenhouse: true,
    cropFieldsUnlocked: true,
    sprinklers: true,
    paths: true,
    soilTiles: true,
    seedStock: true,
    friendship: true,
    vat: true,
    cellar: true,
    farmBoard: true,
    supplyBus: true,
    story: true,
    woodNodes: true,
    stoneNodes: true,
    forageNodes: true,
    landObstacles: true,
    fences: true,
    acres: true,
    guardDogs: true,
    ownsCat: true,
    made: true,
    equipment: true,
    hand: true,
    skills: true,
    fishLog: true,
    hunt: true,
    clock: true,
    revision: true,
    empire: true,
    grocery: true,
    lounge: true,
    restaurant: true,
    bakery: true,
    openingSeen: true,
  } satisfies Record<keyof StackAcresView, true>),
);

/** What a duplicate has to be told again: the action's own answer, never the view, which is read fresh. */
function replayDelta(result: StackAcresActionResult): Record<string, unknown> | null {
  const delta = Object.fromEntries(
    Object.entries(result).filter(([key, value]) => !VIEW_KEYS.has(key) && value !== undefined),
  );
  return Object.keys(delta).length > 0 ? delta : null;
}

/**
 * Runs one action at most once per intent key. A duplicate is never refused: it gets a fresh view plus the first
 * run's recorded answer, or just the view while the first is still running. A throw releases the claim so the next
 * press is a real attempt, unless the work was already done. Only a sale comes without a key: it is replayed from its
 * receipt instead (see the actions route).
 */
export async function runStackAcresAction(
  token: string,
  key: string | null,
  action: string,
  run: (profileId: string) => Promise<StackAcresActionResult>,
  now = new Date(),
): Promise<StackAcresActionResult> {
  const profile = await ensureProfile(token);

  const scope: RevisionScope = { profileId: profile.id, revision: null, finished: false };
  // Covers an action that never read the farm back; `view()` bumps otherwise.
  const bumped = async (): Promise<StackAcresActionResult> => {
    const result = await revisionScope.run(scope, () => run(profile.id)).catch((error: unknown) => {
      if (!scope.finished || error instanceof StackAcresRequestError) throw error;
      console.error("stackacres.read_back_failed", { profileId: profile.id, action, error });
      // 503 because the client resends it with the same key, and the replay reads the farm instead of acting again.
      throw new StackAcresRequestError("That worked, but the farm is slow to answer. Give it a moment.", 503);
    });
    const revision = await bumpRevisionOnce(scope);
    return revision === null ? result : { ...result, revision };
  };

  if (!key) return bumped();

  const claim = await claimStackAcresIntent(profile.id, key, action, now.getTime());
  if (claim.kind === "replay") {
    // Revision BEFORE the view, never in parallel: the other order could pair a newer number with older data,
    // which the client would accept as the truth.
    const revision = await readStackAcresRevision(profile.id);
    const result = await view(profile, now);
    return { ...result, ...(claim.result ?? {}), revision };
  }
  if (claim.kind === "in-flight") {
    // Same ordering, same reason.
    const revision = await readStackAcresRevision(profile.id);
    const result = await view(profile, now);
    return { ...result, revision };
  }

  try {
    const result = await bumped();
    await completeStackAcresIntent(profile.id, key, replayDelta(result));
    return result;
  } catch (error) {
    if (scope.finished) await completeStackAcresIntent(profile.id, key, null);
    else await releaseStackAcresIntent(profile.id, key);
    throw error;
  }
}

export async function readStackAcres(token: string, now = new Date()): Promise<StackAcresView> {
  const profile = await ensureProfile(token);
  // Revision first, for the same reason as the replay branch in `runStackAcresAction`.
  const revision = await readStackAcresRevision(profile.id);
  const [result, starterClaimed] = await Promise.all([
    view(profile, now),
    readStackAcresSecretLedgerQty(profile.id, STARTER_SEEDS_LEDGER_KEY),
  ]);
  return { ...result, revision, openingSeen: starterClaimed >= 1 };
}

/** Stores the job board and the bus's manifest ahead of every action, so a read stays write-free. Never throws. */
export async function prepareStackAcresAction(profileId: string, now = new Date()): Promise<void> {
  await Promise.all([
    storeFarmBoardBeforeAction(profileId, now, async () => {
      const [rows, seedStock, machines] = await Promise.all([
        listStackAcresUnits(profileId),
        readStackAcresSeedStock(profileId),
        listStackAcresMachines(profileId),
      ]);
      return farmBoardFacts(
        rows.map((row) => row.stock),
        seedStock,
        machines.map((machine) => machine.kind),
      );
    }),
    storeSupplyBusBeforeAction(profileId, now, {
      clockOffset: () => readStackAcresClockOffset(profileId),
      ownsMarket: async () => (await readGrocery(profileId)) !== null,
      farm: () => busFarmFor(profileId),
    }),
  ]);
}
