import "server-only";
import { randomUUID } from "node:crypto";
import { STACKACRES_DAY_MS, growDayAt } from "@/lib/stackacres/clock";
import { isHerdMapTile, isHerdStock } from "@/lib/stackacres/herd";
import { HOMESTEAD_MAP_HEIGHT, HOMESTEAD_MAP_WIDTH } from "@/lib/stackacres/homestead-ground";
import { layoutFingerprint } from "@/lib/stackacres/empire-buildings";
import { calendar } from "@/lib/stackacres/regional";
import { SECTOR_LADDER } from "@/lib/stackacres/sectors";
import { listEmpireBuildings, placeEmpireBuilding } from "./stackacres-empire-building-store";
import { adjustGold, completeOnboardingTour, ensureProfile, linkProfileToUser, setStackAcresAccess } from "./profile-store";
import {
  StackAcresRequestError, buyStackAcresHuntingTag, buyStackAcresStock, placeStackAcresAnimal, readStackAcres,
} from "./stackacres-service";
import { advanceStackAcresRevival } from "./stackacres-revival-store";
import { adjustStackAcresInventory, listStackAcresUnits, recordStackAcresSectorCleared } from "./stackacres-store";
import { listStackAcresSaveSlots, touchStackAcresSaveSlot } from "./stackacres-save-slot-store";
import { adminClient } from "./supabase-admin";

/**
 * A farm to try the animals on, on a developer's own computer (scripts/practice-farm.mjs).
 *
 * MEMORY ONLY. It hands out Gold, so it refuses any build that is not a development one, any server that was
 * not started as a practice one, and any server that has a database at all.
 */
export function practiceFarmAllowed(): boolean {
  return process.env.NODE_ENV === "development" && process.env.STACKACRES_PRACTICE === "1" && adminClient() === null;
}

const GOLD = 500_000;
const COOP = { tx: 39, ty: 32 } as const;
const COOP_FENCE = [[45, 33], [45, 34], [39, 31], [44, 35]] as const;
/** Repairs already done, so the gym can be used and a home bought. The rest are left to try. */
const REPAIRED = { shelter: 1, gym: 3 } as const;
const YARD = { tx: 44, ty: 32 } as const;
/** Two of each kind that lives a life, so each can pair in its season. */
const HERD = ["hen", "hen", "pig", "pig", "cattle", "cattle"] as const;

/** The next first day of a spring. Hens pair in spring, cows in summer and sheep in autumn. */
export function nextSpring(from: number): number {
  let day = growDayAt(from, 0) + 1;
  while (calendar(day).season !== 0 || calendar(day).date !== 1) day += 1;
  return from + (day - growDayAt(from, 0)) * STACKACRES_DAY_MS;
}

/** Sets an animal down on the nearest free square to the yard, by the game's own placing rules. */
async function standInYard(token: string, unitId: string, now: Date): Promise<void> {
  const near: { tx: number; ty: number }[] = [];
  for (let ty = 0; ty < HOMESTEAD_MAP_HEIGHT; ty += 2) {
    for (let tx = 0; tx < HOMESTEAD_MAP_WIDTH; tx += 2) if (isHerdMapTile(tx, ty, "homestead")) near.push({ tx, ty });
  }
  near.sort((a, b) => Math.hypot(a.tx - YARD.tx, a.ty - YARD.ty) - Math.hypot(b.tx - YARD.tx, b.ty - YARD.ty));
  let last = "";
  for (const at of near) {
    try {
      await placeStackAcresAnimal(token, { unitId, ...at }, now);
      return;
    } catch (error) {
      if (!(error instanceof StackAcresRequestError)) throw error;
      last = error.message;
    }
  }
  throw new Error(`There was no room in the yard for a practice animal. ${last}`);
}

/** A new guest with a stocked farm in save 1, as of `now`. Answers the session to play it with. */
export async function makePracticeFarm(now: Date): Promise<string> {
  if (!practiceFarmAllowed()) throw new Error("Practice farms are for a development server with no database.");
  const token = randomUUID();
  const profile = await ensureProfile(token);
  await linkProfileToUser(token, randomUUID());
  await setStackAcresAccess(profile.id, true);
  await completeOnboardingTour(token);
  await adjustGold(profile.id, GOLD - profile.goldBalance);
  for (const sector of SECTOR_LADDER) await recordStackAcresSectorCleared(profile.id, sector, now);
  await adjustStackAcresInventory(profile.id, "straw", 200);
  await placeEmpireBuilding(profile.id, null, "coop", "homestead", COOP.tx, COOP.ty, "");
  for (const [tx, ty] of COOP_FENCE) {
    await placeEmpireBuilding(profile.id, null, "fence", "homestead", tx, ty, layoutFingerprint(await listEmpireBuildings(profile.id)));
  }
  for (const stock of HERD) await buyStackAcresStock(token, { stock }, now);
  // Hens keep to the coop's run. The rest wait to be set down.
  for (const unit of await listStackAcresUnits(profile.id)) if (isHerdStock(unit.stock)) await standInYard(token, unit.id, now);
  await buyStackAcresHuntingTag(token, now);
  for (const place of ["shelter", "gym"] as const) {
    for (let stage = 0; stage < REPAIRED[place]; stage += 1) await advanceStackAcresRevival(profile.id, place, stage);
  }
  await readStackAcres(token, now);
  // A farm already in use: no farmer to make, no opening film.
  const [first] = await listStackAcresSaveSlots(profile.id);
  await touchStackAcresSaveSlot(profile.id, first.slot, first.generation);
  return token;
}
