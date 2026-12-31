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
  waterStackAcresUnitsAtOnce,
} from "../stackacres-store";
import { isStackAcresCrop, STACKACRES_CATALOGUE } from "@/lib/stackacres/catalogue";
import { CARE_BONUS_CAP } from "@/lib/stackacres/barn";
import { isStackAcresUnitDry } from "@/lib/stackacres/units";
import type { PlayerProfile } from "@/lib/profile/types";
import { ensureProfile } from "../profile-store";
import { readStackAcresEquipment } from "../stackacres-equipment-store";
import { waterCapacity } from "@/lib/stackacres/water-can";
import { SKILL_XP } from "@/lib/stackacres/skills";
import {
  adoptCommittedRevision,
  farmGrowDay,
  grantSkillXp,
  irrigatedUnitIdsFor,
  parseUnitId,
  recordFarmEvents,
  refusal,
  StackAcresRequestError,
  type StackAcresView,
  view,
  waterClockFor,
  waterRainyCrops,
  lost,
} from "./core";
import { savedAtOnce, sideBySide } from "./payments";
import { isRainyDay } from "@/lib/stackacres/weather";

const CAN_IS_EMPTY = "Your watering can is empty. Fill it at the well.";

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
  return fresh && canWater(fresh, day, irrigated) ? water(fresh) : null;
}

/**
 * Waters beds and tips out what they took in one save, with the XP, and says how many. "apart" when this database
 * can't, and then nothing was written. A bed that changed since it was read is read and tried once more.
 */
async function waterAtOnce(
  profileId: string,
  dry: readonly StoredStackAcresUnit[],
  now: Date,
  day: number,
  irrigated: ReadonlySet<string>,
  capacity: number,
): Promise<number | "empty" | "apart"> {
  const pour = async (rows: readonly StoredStackAcresUnit[]) => {
    const beds = rows.map((unit) => ({ unit, crop: waterClockFor(unit, day), careBonus: manualWaterCareBonus(unit) }));
    const tried = await savedAtOnce("watering", { profileId, beds: beds.length }, (key) =>
      waterStackAcresUnitsAtOnce(profileId, now, capacity, beds, SKILL_XP.water, key),
    );
    if (tried && tried.saved && tried.saved !== "empty") adoptCommittedRevision(tried.saved.revision);
    return tried;
  };
  const first = await pour(dry);
  if (!first) throw new StackAcresRequestError("Couldn't confirm that watering. Try again.", 503);
  if (!first.saved) return "apart";
  if (first.saved === "empty") return "empty";
  const { watered } = first.saved;
  if (watered.size === dry.length) return watered.size;

  // Beds the can didn't reach are as they were read. Only the ones that changed are worth another try.
  const passedOver = new Map(dry.filter(({ id }) => !watered.has(id)).map(({ id, version }) => [id, version]));
  const changed = (await listStackAcresUnits(profileId)).filter(
    (row) => passedOver.has(row.id) && passedOver.get(row.id) !== row.version && canWater(row, day, irrigated),
  );
  if (changed.length === 0) return watered.size;
  const second = await pour(changed);
  return watered.size + (second?.saved && second.saved !== "empty" ? second.saved.watered.size : 0);
}

function canWater(row: StoredStackAcresUnit, day: number, irrigated: ReadonlySet<string>): boolean {
  return row.status === "working" && STACKACRES_CATALOGUE[row.stock].needsWater && isStackAcresUnitDry(row, day, irrigated.has(row.id));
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

  const together = await waterAtOnce(profile.id, [unit], now, day, irrigated, capacity);
  if (together !== "apart") return watered(profile, together, now);

  const remaining = await adjustStackAcresWater(profile.id, -1, capacity);
  if (remaining === null) {
    throw await refusal(profile.id, now, CAN_IS_EMPTY, 400);
  }

  let bed: StoredStackAcresUnit | null;
  try {
    bed = await waterByHand(profile.id, unit, now, day, irrigated);
  } catch (error) {
    await adjustStackAcresWater(profile.id, 1, capacity).catch(lost("water"));
    throw error;
  }
  if (!bed) {
    await adjustStackAcresWater(profile.id, 1, capacity).catch(lost("water"));
    throw await refusal(profile.id, now, "That moved on.");
  }

  await Promise.all([recordFarmEvents(profile.id, [{ kind: "watered", count: 1 }], now), grantSkillXp(profile.id, "farming", SKILL_XP.water)]);
  return view(profile, now);
}

/** The answer to a watering saved in one go, whose XP came with it. */
async function watered(profile: PlayerProfile, count: number | "empty", now: Date): Promise<StackAcresView> {
  if (count === "empty") throw await refusal(profile.id, now, CAN_IS_EMPTY, 400);
  if (count === 0) throw await refusal(profile.id, now, "That moved on.");
  await recordFarmEvents(profile.id, [{ kind: "watered", count }], now);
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
  const dry = rows.filter((row) => named.has(row.id) && canWater(row, day, irrigated));
  if (dry.length === 0) {
    // Already wet is a no-op, as it is for one bed: rain or a sprinkler got there first, or a phone's clock runs fast.
    if (rows.some((row) => named.has(row.id) && row.status === "working" && STACKACRES_CATALOGUE[row.stock].needsWater)) return view(profile, now);
    throw await refusal(profile.id, now, "Nothing here to water.", 404);
  }

  const together = await waterAtOnce(profile.id, dry, now, day, irrigated, capacity);
  if (together !== "apart") return watered(profile, together, now);

  const poured = await pourWater(profile.id, dry.length, capacity);
  if (poured === 0) {
    throw await refusal(profile.id, now, CAN_IS_EMPTY, 400);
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
