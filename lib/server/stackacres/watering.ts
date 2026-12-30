import "server-only";

/**
 * Watering by hand, one bed or several, and refilling the can.
 */

import {
  adjustStackAcresWater,
  fillStackAcresWater,
  getStackAcresUnit,
  listStackAcresUnits,
  readStackAcresWater,
  type StoredStackAcresUnit,
  waterStackAcresUnit,
} from "../stackacres-store";
import { isStackAcresCrop, STACKACRES_CATALOGUE } from "@/lib/stackacres/catalogue";
import { CARE_BONUS_CAP } from "@/lib/stackacres/barn";
import { isStackAcresUnitDry } from "@/lib/stackacres/units";
import { ensureProfile } from "../profile-store";
import { readStackAcresEquipment } from "../stackacres-equipment-store";
import { waterCapacity } from "@/lib/stackacres/water-can";
import { SKILL_XP } from "@/lib/stackacres/skills";
import {
  farmGrowDay,
  grantSkillXp,
  irrigatedUnitIdsFor,
  parseUnitId,
  recordFarmEvents,
  refusal,
  type StackAcresView,
  view,
  waterClockFor,
  waterRainyCrops,
  lost,
} from "./core";
import { sideBySide } from "./payments";
import { isRainyDay } from "@/lib/stackacres/weather";

/**
 * A hand-watering adds one produce to this cycle, up to the cap. Automatic watering passes the stored value
 * through.
 */
function manualWaterCareBonus(row: StoredStackAcresUnit): number {
  return isStackAcresCrop(row.stock)
    ? Math.min(CARE_BONUS_CAP, (row.careBonus ?? 0) + 1)
    : row.careBonus ?? 0;
}

/** Writes a hand-watering, with the same stale-read retry as `feedWithServing`. */
async function waterByHand(
  profileId: string,
  unit: StoredStackAcresUnit,
  now: Date,
  day: number,
  irrigated: ReadonlySet<string>,
): Promise<StoredStackAcresUnit | null> {
  const water = (row: StoredStackAcresUnit) => waterStackAcresUnit(row, now, waterClockFor(row, day), manualWaterCareBonus(row));
  const watered = await water(unit);
  if (watered) return watered;
  const fresh = await getStackAcresUnit(profileId, unit.id);
  return fresh && fresh.status === "working" && STACKACRES_CATALOGUE[fresh.stock].needsWater && isStackAcresUnitDry(fresh, day, irrigated.has(fresh.id))
    ? water(fresh)
    : null;
}

/**
 * The beds as they stand after today's rain. Rain lands when something settles it, so a tap that beat it on a wet day
 * used to be paid the hand-watering bonus the same tap a moment later was not.
 */
async function readBedsAfterRain(profileId: string, now: Date) {
  const [equipment, rows, day] = await Promise.all([
    readStackAcresEquipment(profileId),
    listStackAcresUnits(profileId),
    farmGrowDay(profileId, now),
  ]);
  if (!isRainyDay(profileId, day)) return [equipment, rows, day] as const;
  await waterRainyCrops(profileId, now, day);
  return [equipment, await listStackAcresUnits(profileId), day] as const;
}

/**
 * Waters a dry crop, spending one unit from the watering can.
 *
 * The mirror of `feedStackAcres` on the crop track, and the same guarantee:
 * ready_at moves forward by however long the soil stood dry, so neglected
 * time is never credited as work. Each one also adds a produce (`manualWaterCareBonus`).
 *
 * The water is tipped out before the write it pays for and poured back if
 * that write fails, the same order feed keeps. Sprinklers water for free and
 * never come through here.
 *
 * Watering a crop that is not dry is a no-op: the soil is wet until the next
 * morning, and a second drink the same day would add nothing. Water counts
 * once per growing day per crop.
 */
export async function waterStackAcres(
  token: string,
  unitIdInput: string,
  now = new Date(),
): Promise<StackAcresView> {
  const unitId = parseUnitId(unitIdInput);
  const profile = await ensureProfile(token);
  const [equipment, rows, day] = await readBedsAfterRain(profile.id, now);
  const capacity = waterCapacity(equipment);

  const unit = rows.find((row) => row.id === unitId);
  if (!unit || unit.status !== "working") {
    throw await refusal(profile.id, now, "Nothing here to water.", 404);
  }

  if (!STACKACRES_CATALOGUE[unit.stock].needsWater) {
    throw await refusal(profile.id, now, "That does not grow in soil.", 400);
  }
  // Wet ground is a no-op, not a refusal: a phone whose clock runs fast draws a Water button the server disagrees
  // with.
  const irrigated = await irrigatedUnitIdsFor(profile.id, rows);
  if (!isStackAcresUnitDry(unit, day, irrigated.has(unit.id))) return view(profile, now);

  const remaining = await adjustStackAcresWater(profile.id, -1, capacity);
  if (remaining === null) {
    throw await refusal(profile.id, now, "Your watering can is empty. Fill it at the well.", 400);
  }

  let watered: StoredStackAcresUnit | null;
  try {
    watered = await waterByHand(profile.id, unit, now, day, irrigated);
  } catch (error) {
    await adjustStackAcresWater(profile.id, 1, capacity).catch(lost("water"));
    throw error;
  }
  if (!watered) {
    await adjustStackAcresWater(profile.id, 1, capacity).catch(lost("water"));
    throw await refusal(profile.id, now, "That moved on.");
  }

  await Promise.all([recordFarmEvents(profile.id, [{ kind: "watered", count: 1 }], now), grantSkillXp(profile.id, "farming", SKILL_XP.water)]);
  return view(profile, now);
}

/** Waters every named unit still dry, until the can runs out. Only watering nobody is refused. */
export async function waterStackAcresGroup(
  token: string,
  unitIdsInput: readonly string[],
  now = new Date(),
): Promise<StackAcresView> {
  const profile = await ensureProfile(token);
  const named = new Set(unitIdsInput.map((id) => parseUnitId(id)));

  const [equipment, rows, day] = await readBedsAfterRain(profile.id, now);
  const capacity = waterCapacity(equipment);
  const irrigated = await irrigatedUnitIdsFor(profile.id, rows);
  const dry = rows.filter(
    (row) =>
      named.has(row.id) &&
      row.status === "working" &&
      STACKACRES_CATALOGUE[row.stock].needsWater &&
      isStackAcresUnitDry(row, day, irrigated.has(row.id)),
  );
  if (dry.length === 0) {
    if (isRainyDay(profile.id, day) && rows.some((row) => named.has(row.id) && row.status === "working" && STACKACRES_CATALOGUE[row.stock].needsWater)) {
      return view(profile, now);
    }
    throw await refusal(profile.id, now, "Nothing here to water.", 404);
  }

  const poured = await pourWater(profile.id, dry.length, capacity);
  if (poured === 0) {
    throw await refusal(profile.id, now, "Your watering can is empty. Fill it at the well.", 400);
  }
  let wateredCount = 0;
  try {
    await sideBySide(
      dry.slice(0, poured),
      async (unit) => {
        const watered = await waterByHand(profile.id, unit, now, day, irrigated);
        if (watered) wateredCount += 1;
        return watered;
      },
      (row) => row !== null,
      (unit, error) => console.error("stackacres.water_failed", { profileId: profile.id, unitId: unit.id, error }),
    );
  } finally {
    // Whatever wasn't used goes back in the can.
    if (wateredCount < poured) await adjustStackAcresWater(profile.id, poured - wateredCount, capacity).catch(lost("water"));
  }
  if (wateredCount === 0) throw await refusal(profile.id, now, "That moved on.");

  await Promise.all([recordFarmEvents(profile.id, [{ kind: "watered", count: wateredCount }], now), grantSkillXp(profile.id, "farming", SKILL_XP.water * wateredCount)]);
  return view(profile, now);
}

/** Takes up to `wanted` from the can in one go, and says how much it got. */
async function pourWater(profileId: string, wanted: number, capacity: number): Promise<number> {
  let amount = Math.min(wanted, capacity);
  while (amount > 0) {
    if ((await adjustStackAcresWater(profileId, -amount, capacity)) !== null) return amount;
    amount = Math.min(amount - 1, await readStackAcresWater(profileId, capacity));
  }
  return 0;
}

export async function drawStackAcresWater(token: string, now = new Date()): Promise<StackAcresView> {
  const profile = await ensureProfile(token);
  await fillStackAcresWater(profile.id, waterCapacity(await readStackAcresEquipment(profile.id)));
  return view(profile, now);
}
