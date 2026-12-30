import "server-only";

/**
 * Buying feed, feeding one animal or a whole pen, and the Feed Silo that feeds while the player is away.
 */

import { STACKACRES_FEED, STACKACRES_FEED_SHIPMENTS_PER_PURCHASE, type StackAcresStock } from "@/lib/stackacres/catalogue";
import { ensureProfile } from "../profile-store";
import { applyInfluenceDiscount } from "@/lib/stackacres/influence-tiers";
import {
  adjustStackAcresFeed,
  adjustStackAcresInventory,
  feedStackAcresUnit,
  getStackAcresUnit,
  listStackAcresMachines,
  readStackAcresFeed,
  readStackAcresInfluence,
  readStackAcresInventory,
  feedStackAcresUnitAtOnce,
  type StoredStackAcresUnit,
  writeStackAcresSiloFeeds,
} from "../stackacres-store";
import { effectiveStackAcresCycle, finishedBeforeHungry, hungryAtFor, isStackAcresUnitHungry } from "@/lib/stackacres/units";
import { feedingToast, requiresBedding, servingBonus, servingOrder, type ServingSource, STRAW_SHORT } from "@/lib/stackacres/feeding";
import { stackacresExchangeDay } from "@/lib/stackacres/exchange";
import { planSiloFeeding, siloFeedsLeft, siloFeedsUsed } from "@/lib/stackacres/feed-silo";
import { readHerd, withLives } from "../stackacres-herd-book-service";
import { SKILL_XP } from "@/lib/stackacres/skills";
import { PEN_ZONE_IDS, type ZoneId } from "@/lib/stackacres/zones";
import { stockZone } from "@/lib/stackacres/world";
import {
  barnComfortFor,
  farmComfort,
  grantSkillXp,
  parseUnitId,
  recordFarmEvents,
  refusal,
  requireUnlockedShopEntry,
  rowsWithLives,
  snapshots,
  StackAcresRequestError,
  type StackAcresView,
  view,
  viewAfresh,
  lost,
} from "./core";
import { payForChange, returnItems, savedAtOnce, threeTries } from "./payments";
import type { StackAcresActionResult } from "./runner";

export async function buyStackAcresFeed(
  token: string,
  input: { itemId?: unknown; quantity?: unknown },
  now = new Date(),
): Promise<StackAcresView> {
  const itemId = typeof input.itemId === "string" ? input.itemId : "";
  const item = STACKACRES_FEED[itemId];
  if (!item) throw new StackAcresRequestError("No such shipment.", 400);
  const profile = await ensureProfile(token);

  const quantity = Math.trunc(typeof input.quantity === "number" ? input.quantity : 1);
  if (!Number.isFinite(quantity) || quantity < 1 || quantity > STACKACRES_FEED_SHIPMENTS_PER_PURCHASE) {
    throw new StackAcresRequestError(
      `Buy between 1 and ${STACKACRES_FEED_SHIPMENTS_PER_PURCHASE} shipments at a time.`,
      400,
    );
  }

  await requireUnlockedShopEntry(item, profile.id, now);

  const unitPrice = applyInfluenceDiscount(item.cost, await readStackAcresInfluence(profile.id));
  const price = unitPrice * quantity;
  const held = await readStackAcresFeed(profile.id);

  await payForChange(profile.id, now, {
    gold: price,
    reason: "stackacres_feed",
    short: `${quantity} x ${item.label} costs ${price.toLocaleString()} Gold.`,
    change: () => adjustStackAcresFeed(profile.id, item.servings * quantity),
    landed: async () => (await readStackAcresFeed(profile.id)) > held,
  });

  return viewAfresh(token, now);
}

/**
 * What feeding now pushes `readyAt` to: forward by the time spent hungry, so neglect is not credited as work.
 * `newStartedAt` is set only when a `spoils` unit skipped spoiled cycles and the row must catch up.
 */
function feedPushFor(
  unit: StoredStackAcresUnit,
  now: Date,
  comfort: number,
): { pushed: Date; newStartedAt: Date | null } {
  const effective = effectiveStackAcresCycle(unit, now, comfort);
  const hungryAt = hungryAtFor({ stock: unit.stock, lastFedAt: effective.lastFedAt }, comfort);
  const hungrySince = hungryAt ? Date.parse(hungryAt) : NaN;
  const starvedMs = Number.isFinite(hungrySince) ? Math.max(0, now.getTime() - hungrySince) : 0;
  const readyAt = Date.parse(effective.readyAt);
  const pushed = new Date((Number.isFinite(readyAt) ? readyAt : now.getTime()) + starvedMs);
  const newStartedAt = effective.startedAt === unit.startedAt ? null : new Date(effective.startedAt);
  return { pushed, newStartedAt };
}

/** Null when there is none left. */
function takeServing(profileId: string, source: ServingSource): Promise<number | null> {
  return source === "feed" ? adjustStackAcresFeed(profileId, -1) : adjustStackAcresInventory(profileId, source, -1);
}

/**
 * Spends one serving from the first place in `servingOrder` that has one. `planServings` in
 * lib/stackacres/feeding.ts predicts the same rule on the client.
 */
async function spendServing(profileId: string, stock: StackAcresStock): Promise<ServingSource | null> {
  for (const source of servingOrder(stock)) {
    if ((await takeServing(profileId, source)) !== null) return source;
  }
  return null;
}

async function refundServing(profileId: string, source: ServingSource): Promise<void> {
  if (source === "feed") {
    await threeTries(
      () => adjustStackAcresFeed(profileId, 1),
      (attempt, error) => console.error("stackacres.feed_refund_failed", { profileId, attempt, error }),
    );
  } else {
    await returnItems(profileId, [{ item: source, quantity: 1 }]);
  }
}

async function spendBedding(profileId: string, stock: StackAcresStock): Promise<boolean> {
  return !requiresBedding(stock) || (await adjustStackAcresInventory(profileId, "straw", -1)) !== null;
}

async function refundBedding(profileId: string, stock: StackAcresStock): Promise<void> {
  if (requiresBedding(stock)) await returnItems(profileId, [{ item: "straw", quantity: 1 }]);
}

/**
 * Feeds every animal that went hungry, as of the moment it did. Runs only inside writes, never a read. Today's
 * allowance is claimed first under the Silo row's version, so two requests cannot both spend it.
 */
export async function runFeedSilo(profileId: string, now: Date): Promise<number> {
  const machines = await listStackAcresMachines(profileId);
  const silo = machines.find((machine) => machine.kind === "feed_silo");
  if (!silo) return 0;
  const day = stackacresExchangeDay(now);
  const budget = siloFeedsLeft(silo, day);
  if (budget === 0) return 0;

  const [units, inventory, feed] = await Promise.all([
    // One growing up or at rest eats nothing.
    rowsWithLives(profileId).then((rows) => rows.filter((row) => !row.life?.idle)),
    readStackAcresInventory(profileId),
    readStackAcresFeed(profileId),
  ]);
  const plan = planSiloFeeding(
    units,
    inventory,
    feed,
    budget,
    now,
    new Date(silo.createdAt),
    farmComfort(machines.map((machine) => machine.kind)),
  );
  if (plan.servings === 0) return 0;

  const used = siloFeedsUsed(silo, day);
  const claimed = await writeStackAcresSiloFeeds(silo, day, used + plan.servings);
  if (!claimed) return 0;

  let served = 0;
  /** Meals nobody can say were eaten. They stay counted, or the Silo could go over its day. */
  let unsure = 0;
  for (const feeding of plan.feedings) {
    const unit = units.find((candidate) => candidate.id === feeding.unitId);
    if (!unit) continue;
    const startedAt = feeding.clock?.startedAt ? new Date(feeding.clock.startedAt) : null;
    const readyAt = new Date(feeding.clock?.readyAt ?? unit.readyAt);

    // Every serving it missed, or as many of them as there still is.
    const meals = feeding.sources.map((_, spare, all) => {
      const servings = all.slice(0, all.length - spare);
      return {
        servings,
        straw: requiresBedding(unit.stock) ? servings.length : 0,
        fedAt: new Date(feeding.fedAts[servings.length - 1]),
        feedBonus: startedAt ? 0 : unit.feedBonus,
      };
    });
    const together = await savedAtOnce("silo_meal", { profileId, unitId: unit.id }, (key) =>
      feedStackAcresUnitAtOnce(unit, { readyAt, startedAt }, meals, key),
    );
    if (!together) {
      unsure += feeding.sources.length;
      continue;
    }
    if (together.saved) {
      if (typeof together.saved === "object") served += meals[together.saved.meal].servings.length;
      continue;
    }

    const spent: ServingSource[] = [];
    for (const source of feeding.sources) {
      if (!(await spendBedding(profileId, unit.stock))) break;
      const left = await takeServing(profileId, source).catch((error: unknown) => {
        console.error("stackacres.silo_feed_failed", { profileId, unitId: unit.id, error });
        return null;
      });
      if (left === null) {
        await refundBedding(profileId, unit.stock);
        break;
      }
      spent.push(source);
    }
    if (spent.length === 0) continue;

    // Fed at its hunger moment and ready_at left alone, so no time is lost, unless it was hungry before the build.
    const fedAt = new Date(feeding.fedAts[spent.length - 1]);
    let written: StoredStackAcresUnit | null = null;
    try {
      written = await feedStackAcresUnit(unit, fedAt, readyAt, startedAt, 0);
    } catch (error) {
      console.error("stackacres.silo_feed_failed", { profileId, unitId: unit.id, error });
    }
    if (!written) {
      for (const source of spent) {
        await refundServing(profileId, source);
        await refundBedding(profileId, unit.stock);
      }
      continue;
    }
    served += spent.length;
  }

  if (served + unsure < plan.servings) {
    // A lost race here leaves the allowance claimed, never over the cap.
    await writeStackAcresSiloFeeds(claimed, day, used + served + unsure).catch(lost("silo feed count"));
  }
  return served;
}

const OUT_OF_FEED = "You are out of feed. Buy a shipment first.";

function fedResult(sources: readonly ServingSource[]): Pick<StackAcresActionResult, "fed"> {
  const toast = feedingToast(sources);
  return toast ? { fed: { toast } } : {};
}

/**
 * Feeds `unit` a serving already spent. A miss is usually a stale read (another write touched this unit), so
 * it is re-read and tried once more, or the client's optimistic "fed" flickers back to hungry.
 */
async function feedWithServing(
  profileId: string,
  unit: StoredStackAcresUnit,
  source: ServingSource,
  now: Date,
  comfort: number,
): Promise<StoredStackAcresUnit | null> {
  const feed = (row: StoredStackAcresUnit) => {
    const { pushed, newStartedAt } = feedPushFor(row, now, comfort);
    return feedStackAcresUnit(row, now, pushed, newStartedAt, servingBonus(row.stock, source, row.feedBonus));
  };
  const fed = await feed(unit);
  if (fed) return fed;
  const fresh = await getStackAcresUnit(profileId, unit.id);
  return fresh && isStackAcresUnitHungry(fresh, now, comfort) ? feed(fresh) : null;
}

/** The whole meal in one save. "apart" when this database can't, and then nothing was written. */
async function serveMealAtOnce(
  profileId: string,
  unit: StoredStackAcresUnit,
  now: Date,
  comfort: number,
): Promise<ServingSource | "no-bedding" | "no-feed" | "moved-on" | "apart"> {
  const sources = servingOrder(unit.stock);
  const serve = async (row: StoredStackAcresUnit) => {
    const { pushed, newStartedAt } = feedPushFor(row, now, comfort);
    const meals = sources.map((source) => ({
      servings: [source],
      straw: requiresBedding(row.stock) ? 1 : 0,
      fedAt: now,
      feedBonus: (newStartedAt ? 0 : row.feedBonus) + servingBonus(row.stock, source, row.feedBonus),
    }));
    const tried = await savedAtOnce("meal", { profileId, unitId: row.id }, (key) =>
      feedStackAcresUnitAtOnce(row, { readyAt: pushed, startedAt: newStartedAt }, meals, key),
    );
    if (!tried) throw new StackAcresRequestError("Couldn't confirm that meal. Try again.", 503);
    if (!tried.saved) return "apart";
    return typeof tried.saved === "string" ? tried.saved : sources[tried.saved.meal];
  };
  const served = await serve(unit);
  if (served !== "moved-on") return served;
  const fresh = await getStackAcresUnit(profileId, unit.id);
  return fresh && isStackAcresUnitHungry(fresh, now, comfort) ? serve(fresh) : served;
}

/** One meal from the stores: bedding, a serving, then the animal. Whatever left goes back unless it was fed. */
async function serveMeal(
  profileId: string,
  unit: StoredStackAcresUnit,
  now: Date,
  comfort: number,
): Promise<ServingSource | "no-bedding" | "no-feed" | "moved-on"> {
  const together = await serveMealAtOnce(profileId, unit, now, comfort);
  if (together !== "apart") return together;

  if (!(await spendBedding(profileId, unit.stock))) return "no-bedding";
  let source: ServingSource | null = null;
  try {
    source = await spendServing(profileId, unit.stock);
    if (source !== null && (await feedWithServing(profileId, unit, source, now, comfort))) return source;
  } catch (error) {
    // The meal can be saved and only its answer lost.
    const after = source === null ? null : await getStackAcresUnit(profileId, unit.id).catch(() => null);
    if (source !== null && after?.lastFedAt && Date.parse(after.lastFedAt) === now.getTime()) return source;
    if (source !== null) await refundServing(profileId, source);
    await refundBedding(profileId, unit.stock);
    throw error;
  }
  if (source !== null) await refundServing(profileId, source);
  await refundBedding(profileId, unit.stock);
  return source === null ? "no-feed" : "moved-on";
}

export async function feedStackAcres(
  token: string,
  unitIdInput: string,
  now = new Date(),
): Promise<StackAcresActionResult> {
  const unitId = parseUnitId(unitIdInput);
  const profile = await ensureProfile(token);

  const unit = await getStackAcresUnit(profile.id, unitId);
  if (!unit || unit.status !== "working") {
    throw await refusal(profile.id, now, "Nothing here eats.", 404);
  }

  const idle = withLives([unit], await readHerd(profile.id))[0].life?.idle;
  if (idle) {
    throw new StackAcresRequestError(idle === "young" ? "It feeds itself while it's growing up." : "It has earned its rest and looks after itself.", 409, {
      round: await snapshots(profile.id, now),
    });
  }

  // Read once for this whole call: a Barn widens the window, and the check
  // that refuses a full animal, the push that pays back its starved time and
  // the retry below all have to be asking the same question.
  const comfort = await barnComfortFor(profile.id);

  // Without this a full hen could be fed Spinach over and over, each adding an egg. Checked on the stored row, so
  // a long-unfed hen can still be fed to restart it.
  const hungryAt = hungryAtFor(unit, comfort);
  if (hungryAt === null) {
    throw await refusal(profile.id, now, "Nothing here eats.", 404);
  }
  if (Date.parse(hungryAt) > now.getTime()) {
    throw await refusal(profile.id, now, "Not hungry yet.");
  }
  if (finishedBeforeHungry(unit.stock, unit.readyAt, hungryAt)) {
    throw await refusal(profile.id, now, "It has finished. Collect from it first.");
  }

  const served = await serveMeal(profile.id, unit, now, comfort);
  if (served === "no-bedding") throw await refusal(profile.id, now, STRAW_SHORT, 400);
  if (served === "no-feed") throw await refusal(profile.id, now, OUT_OF_FEED, 400);
  if (served === "moved-on") throw await refusal(profile.id, now, "That moved on.");

  await Promise.all([recordFarmEvents(profile.id, [{ kind: "fed", count: 1 }], now), grantSkillXp(profile.id, "husbandry", SKILL_XP.feed)]);
  return { ...(await view(profile, now)), ...fedResult([served]) };
}

/** Feeds a pen, soonest-hungry first, until the feed runs out. Only feeding nobody is refused. */
export async function feedStackAcresPen(
  token: string,
  zone: ZoneId,
  now = new Date(),
): Promise<StackAcresActionResult> {
  const profile = await ensureProfile(token);
  if (!PEN_ZONE_IDS.includes(zone)) {
    throw await refusal(profile.id, now, "That is not a pen.", 400);
  }

  const comfort = await barnComfortFor(profile.id);
  const hungry = (await rowsWithLives(profile.id))
    .filter((row) => stockZone(row.stock) === zone && isStackAcresUnitHungry(row, now, comfort))
    .sort((a, b) => {
      const ea = effectiveStackAcresCycle(a, now, comfort);
      const eb = effectiveStackAcresCycle(b, now, comfort);
      const hungryA = hungryAtFor({ stock: a.stock, lastFedAt: ea.lastFedAt }, comfort) ?? "";
      const hungryB = hungryAtFor({ stock: b.stock, lastFedAt: eb.lastFedAt }, comfort) ?? "";
      return hungryA.localeCompare(hungryB);
    });
  if (hungry.length === 0) {
    throw await refusal(profile.id, now, "Nobody in this pen is hungry.");
  }

  let outOfBedding = false;
  const sources: ServingSource[] = [];
  for (const unit of hungry) {
    let served: Awaited<ReturnType<typeof serveMeal>>;
    try {
      served = await serveMeal(profile.id, unit, now, comfort);
    } catch (error) {
      // The animals already fed stay fed. Only throw if nothing went through.
      if (sources.length === 0) throw error;
      break;
    }
    if (served === "moved-on") continue;
    if (served === "no-bedding" || served === "no-feed") {
      outOfBedding = served === "no-bedding";
      break;
    }
    sources.push(served);
  }

  const fedCount = sources.length;
  if (fedCount === 0) {
    throw await refusal(profile.id, now, outOfBedding ? STRAW_SHORT : OUT_OF_FEED, 400);
  }
  await Promise.all([recordFarmEvents(profile.id, [{ kind: "fed", count: fedCount }], now), grantSkillXp(profile.id, "husbandry", SKILL_XP.feed * fedCount)]);
  return { ...(await view(profile, now)), ...fedResult(sources) };
}
