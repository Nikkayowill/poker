/** What the night summary adds up, filed by farm and farm day so a reload keeps it and a new morning starts it afresh. */

export interface DayTallyData {
  watered: number;
  ready: number;
  earned: number;
  spent: number;
  /** What went up today, and the Gold in it, kept apart from the day's spending. */
  built: readonly string[];
  invested: number;
}

export const NEW_DAY: DayTallyData = { watered: 0, ready: 0, earned: 0, spent: 0, built: [], invested: 0 };

const COUNTS = ["watered", "ready", "earned", "spent", "invested"] as const;

interface FarmDay {
  /** The player and their save. Null before a farm is open, when nothing is stored. */
  save: string | null;
  day: number;
}

const storageKey = (save: string) => `stackacres-day-v1:${save}`;

/** Only this day's tally counts. An older one is left to be written over. */
export function parseDayTally(raw: string | null, day: number): DayTallyData {
  try {
    const found = raw ? JSON.parse(raw) : null;
    if (!found || found.day !== day) return NEW_DAY;
    const { tally } = found;
    if (!COUNTS.every((name) => Number.isFinite(tally[name]) && tally[name] >= 0)) return NEW_DAY;
    if (!Array.isArray(tally.built) || !tally.built.every((label: unknown) => typeof label === "string")) return NEW_DAY;
    return tally;
  } catch {
    return NEW_DAY;
  }
}

export class DayTally {
  private held: (FarmDay & { tally: DayTallyData }) | null = null;

  constructor(private readonly today: () => FarmDay) {}

  get(): DayTallyData {
    const { save, day } = this.today();
    if (this.held?.save !== save || this.held.day !== day) this.held = { save, day, tally: this.stored(save, day) };
    return this.held.tally;
  }

  add(change: Partial<DayTallyData>): void {
    const tally = { ...this.get() };
    for (const name of COUNTS) tally[name] += change[name] ?? 0;
    if (change.built) tally.built = [...tally.built, ...change.built];
    const { save, day } = this.today();
    this.held = { save, day, tally };
    if (save === null) return;
    try {
      window.localStorage.setItem(storageKey(save), JSON.stringify({ day, tally }));
    } catch {
    }
  }

  private stored(save: string | null, day: number): DayTallyData {
    if (save === null) return NEW_DAY;
    try {
      return parseDayTally(window.localStorage.getItem(storageKey(save)), day);
    } catch {
      return NEW_DAY;
    }
  }
}
