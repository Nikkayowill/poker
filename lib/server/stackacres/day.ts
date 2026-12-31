import "server-only";

/**
 * Sleeping to the next morning, starting a day, and settling rain.
 */

import { siloReport } from "@/lib/stackacres/feed-silo";
import { ensureProfile } from "../profile-store";
import { runFeedSilo } from "./feeding";
import { readStackAcresClockOffset, writeStackAcresClockOffset } from "../stackacres-clock-store";
import { canSleepAt, gameHourAt, growDayAt, NOT_SLEEPY, offsetAfterSleep } from "@/lib/stackacres/clock";
import { EARLY_NIGHT_LEDGER_KEY, earlyNight } from "@/lib/stackacres/early-night";
import { readStackAcresHiredHand } from "../stackacres-hired-hand-store";
import { adjustStackAcresSecretLedger, readStackAcresSecretLedgerQty } from "../stackacres-tables/ledgers";
import {
  farmGrowDay,
  restStackAcresEnergy,
  snapshots,
  StackAcresRequestError,
  type StackAcresView,
  view,
  waterRainyCrops,
} from "./core";

/**
 * Jumps the farm clock to the next 6 AM and fills energy. Energy goes first, so a failed fill leaves the clock
 * alone. Rain falls on both sides of the jump; a failed morning write is only logged, since `settleStackAcresRain`
 * catches up.
 */
export async function sleepStackAcres(token: string, now = new Date()): Promise<StackAcresView> {
  const profile = await ensureProfile(token);
  const nowMs = now.getTime();
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const offset = await readStackAcresClockOffset(profile.id);
    const hour = gameHourAt(nowMs, offset);
    const early = !canSleepAt(hour);
    if (early && !(await mayTurnInEarly(profile.id, hour, now))) throw new StackAcresRequestError(NOT_SLEEPY, 409);
    await waterRainyCrops(profile.id, now, growDayAt(nowMs, offset));
    await restStackAcresEnergy(profile.id, now);
    const nextOffset = offsetAfterSleep(nowMs, offset);
    if (await writeStackAcresClockOffset(profile.id, offset, nextOffset, now)) {
      if (early) {
        await adjustStackAcresSecretLedger(profile.id, EARLY_NIGHT_LEDGER_KEY, 1).catch((error: unknown) =>
          console.error("stackacres.early_night_not_recorded", { profileId: profile.id, error }),
        );
      }
      try {
        await waterRainyCrops(profile.id, now, growDayAt(nowMs, nextOffset));
      } catch (error) {
        console.error("stackacres.morning_rain_failed", { profileId: profile.id, error });
      }
      return view(profile, now);
    }
  }
  throw new StackAcresRequestError("That moved on.", 409);
}

/** See `earlyNight`. The clock's compare-and-set stops two taps from both using it. */
async function mayTurnInEarly(profileId: string, hour: number, now: Date): Promise<boolean> {
  const { units } = await snapshots(profileId, now);
  return earlyNight(hour, units) && (await readStackAcresSecretLedgerQty(profileId, EARLY_NIGHT_LEDGER_KEY)) === 0;
}

export async function settleStackAcresRain(token: string, now = new Date()): Promise<StackAcresView> {
  const profile = await ensureProfile(token);
  await waterRainyCrops(profile.id, now, await farmGrowDay(profile.id, now));
  return view(profile, now);
}

/**
 * Sent once when the player comes back to a farm with hungry animals and a Feed Silo, so what it owes from the time
 * away is fed as they arrive. Not before a meal by hand: the Silo never serves a bonus crop, and would take that
 * choice away.
 */
export async function runStackAcresSiloFor(
  token: string,
  now = new Date(),
): Promise<StackAcresView & { silo: { line: string | null } }> {
  const profile = await ensureProfile(token);
  const served = await runFeedSilo(profile.id, now);
  const farm = await view(profile, now);
  const silo = farm.machines.find((machine) => machine.kind === "feed_silo");
  const stores = { inventory: farm.inventory, feed: farm.feed, feedsLeft: silo?.autoFeedsLeft ?? 0 };
  return { ...farm, silo: { line: silo ? siloReport(served, farm.units, stores) : null } };
}

/**
 * A new farm's clock starts at 6 AM. Skipped once a hand is hired: he is paid by game day, and moving the clock
 * could shift a payday.
 */
export async function beginStackAcresDay(token: string, now = new Date()): Promise<StackAcresView> {
  const profile = await ensureProfile(token);
  const offset = await readStackAcresClockOffset(profile.id);
  if (offset === 0 && !(await readStackAcresHiredHand(profile.id))) {
    await writeStackAcresClockOffset(profile.id, 0, offsetAfterSleep(now.getTime(), 0), now);
  }
  return view(profile, now);
}
