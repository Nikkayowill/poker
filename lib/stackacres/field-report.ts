/** The crops as a line each for the Farm menu: what is ripe, what is dry, how long the rest will be. */
import { isLivestock } from "./catalogue";
import { cropDaysLeft, dayCount, type StackAcresUnitSnapshot } from "./units";

export interface FieldReport {
  readonly place: "beds" | "greenhouse";
  readonly detail: string;
  /** Something there wants the player now. */
  readonly ready: boolean;
}

function reportOn(place: FieldReport["place"], crops: readonly StackAcresUnitSnapshot[], empty: number): FieldReport | null {
  if (crops.length === 0 && empty === 0) return null;
  const count = (state: StackAcresUnitSnapshot["state"]) => crops.filter((crop) => crop.state === state).length;
  const ripe = count("ready");
  const dry = count("dry");
  const mucked = count("mucked");
  const parts: string[] = [];
  if (ripe > 0) parts.push(`${ripe} ready to pick`);
  if (dry > 0) parts.push(`${dry} ${dry === 1 ? "needs" : "need"} water`);
  if (mucked > 0) parts.push(`${mucked} to clear`);
  if (parts.length === 0) {
    const growing = crops.filter((crop) => crop.state === "working");
    if (growing.length > 0) {
      const soonest = Math.min(...growing.map(cropDaysLeft));
      const first = growing.filter((crop) => cropDaysLeft(crop) === soonest).length;
      parts.push(first === growing.length
        ? `${growing.length} growing, ready in ${dayCount(soonest)}`
        : `${growing.length} growing, the first ${first === 1 ? "one" : first} in ${dayCount(soonest)}`);
    }
  }
  // Two things to do are enough for one line on a phone.
  if (empty > 0 && parts.length < 2) parts.push(`${empty} empty`);
  return { place, detail: parts.join(", "), ready: ripe > 0 || dry > 0 || mucked > 0 };
}

/** `beds` is how many are dug outdoors, or undefined where that is not known. */
export function fieldReports(units: readonly StackAcresUnitSnapshot[], beds?: number): FieldReport[] {
  const crops = units.filter((unit) => !isLivestock(unit.stock));
  const outdoors = crops.filter((crop) => crop.housedIn !== "greenhouse");
  const empty = beds === undefined ? 0 : Math.max(0, beds - outdoors.length);
  return [
    reportOn("beds", outdoors, empty),
    reportOn("greenhouse", crops.filter((crop) => crop.housedIn === "greenhouse"), 0),
  ].filter((report) => report !== null);
}
