/**
 * The farmer's own skills.
 *
 * A tool sets the ceiling and a skill decides how much of it you get. Skills
 * rise only by doing the work: no points to spend, no picks, no choices. Five
 * of them, named the way a working farm would name them.
 *
 * Levels run 0 to 10. XP comes from the work itself, written by the server
 * inside the action that did the work (lib/server/stackacres-service.ts);
 * the browser never says how much it earned.
 *
 * What a level changes is small and never touches Gold. A skill can save a
 * swing or widen the fishing gauge a little. It never changes what anything
 * pays, what goes through the Gold ledger or any daily limit.
 *
 * Farming and Husbandry only count XP for now. Their effects come with the
 * wider hoe and watering rows. Hunting steadies the bow and quiets the
 * farmer (./hunt-aim.ts, ./hunt-proximity.ts).
 */

export const SKILL_IDS = ["farming", "forestry", "fishing", "husbandry", "hunting", "fitness"] as const;
export type SkillId = (typeof SKILL_IDS)[number];

export const SKILL_LABELS: Readonly<Record<SkillId, string>> = {
  farming: "Farming",
  forestry: "Forestry",
  fishing: "Fishing",
  husbandry: "Husbandry",
  hunting: "Hunting",
  fitness: "Fitness",
};

/** What each skill is learned by, for the Journal. */
export const SKILL_BLURBS: Readonly<Record<SkillId, string>> = {
  farming: "Learned by watering and bringing in crops.",
  forestry: "Learned with the axe and the pick.",
  fishing: "Learned at the dock.",
  husbandry: "Learned by feeding and collecting from animals.",
  hunting: "Learned in the Deep Woods, one clean shot at a time.",
  fitness: "Trained at the Community Gym. The fitter you are, the less hard work wears you out.",
};

export const MAX_SKILL_LEVEL = 10;

export function isSkillId(value: unknown): value is SkillId {
  return typeof value === "string" && (SKILL_IDS as readonly string[]).includes(value);
}

/** XP held in each skill. */
export type SkillXp = Readonly<Record<SkillId, number>>;

export const NO_SKILL_XP: SkillXp = { farming: 0, forestry: 0, fishing: 0, husbandry: 0, hunting: 0, fitness: 0 };

/** Total XP that gets a skill to `level`. Level 0 is where everyone starts. */
export function xpForLevel(level: number): number {
  const clamped = Math.max(0, Math.min(MAX_SKILL_LEVEL, Math.trunc(level)));
  return 15 * clamped * clamped;
}

export function levelForXp(xp: number): number {
  const held = Number.isFinite(xp) ? Math.max(0, xp) : 0;
  let level = 0;
  while (level < MAX_SKILL_LEVEL && held >= xpForLevel(level + 1)) level += 1;
  return level;
}

export interface SkillProgress {
  readonly skill: SkillId;
  readonly label: string;
  /** What the skill is learned by, for the Journal. */
  readonly blurb: string;
  readonly level: number;
  readonly xp: number;
  /** XP earned since this level began. */
  readonly intoLevel: number;
  /** XP this level takes in all. 0 at the top. */
  readonly levelSpan: number;
  /** 0 to 1 toward the next level. 1 at the top. */
  readonly fraction: number;
  readonly maxed: boolean;
}

export function skillProgress(skill: SkillId, xpInput: number): SkillProgress {
  const xp = Number.isFinite(xpInput) ? Math.max(0, Math.trunc(xpInput)) : 0;
  const level = levelForXp(xp);
  const maxed = level >= MAX_SKILL_LEVEL;
  const start = xpForLevel(level);
  const levelSpan = maxed ? 0 : xpForLevel(level + 1) - start;
  const intoLevel = xp - start;
  return {
    skill,
    label: SKILL_LABELS[skill],
    blurb: SKILL_BLURBS[skill],
    level,
    xp,
    intoLevel,
    levelSpan,
    fraction: maxed ? 1 : intoLevel / levelSpan,
    maxed,
  };
}

export function skillLevels(xp: SkillXp): Record<SkillId, number> {
  return {
    farming: levelForXp(xp.farming),
    forestry: levelForXp(xp.forestry),
    fishing: levelForXp(xp.fishing),
    husbandry: levelForXp(xp.husbandry),
    hunting: levelForXp(xp.hunting),
    fitness: levelForXp(xp.fitness),
  };
}

/** Reads stored XP, ignoring anything that is not a whole, non-negative number. */
export function parseSkillXp(rows: readonly { skill: unknown; xp: unknown }[]): SkillXp {
  const out: Record<SkillId, number> = { ...NO_SKILL_XP };
  for (const row of rows) {
    if (!isSkillId(row.skill)) continue;
    const xp = Number(row.xp);
    if (Number.isFinite(xp) && xp > 0) out[row.skill] = Math.trunc(xp);
  }
  return out;
}

/** XP one piece of work earns. Every number here is per unit of work done. */
export const SKILL_XP = {
  /** One landed swing of the axe or pick. */
  swing: 1,
  /** The swing that fells a tree or breaks a rock, on top of the swing itself. */
  finishingSwing: 2,
  /** One fish landed. */
  fish: 5,
  /** One crop watered. */
  water: 1,
  /** One bed of crops brought in. */
  harvest: 1,
  /** One animal fed. */
  feed: 1,
  /** One animal collected from. */
  collect: 1,
} as const;

export interface SkillLevelUp {
  readonly skill: SkillId;
  readonly level: number;
}

/** The higher of two readings, skill by skill. XP only goes up, so a late answer never takes any back. */
export function mergeSkillXp(a: SkillXp, b: SkillXp): SkillXp {
  return {
    farming: Math.max(a.farming, b.farming),
    forestry: Math.max(a.forestry, b.forestry),
    fishing: Math.max(a.fishing, b.fishing),
    husbandry: Math.max(a.husbandry, b.husbandry),
    hunting: Math.max(a.hunting, b.hunting),
    fitness: Math.max(a.fitness, b.fitness),
  };
}

/** Skills that reached a higher level between two readings of XP. */
export function levelUpsBetween(before: SkillXp, after: SkillXp): SkillLevelUp[] {
  const out: SkillLevelUp[] = [];
  for (const skill of SKILL_IDS) {
    const from = levelForXp(before[skill]);
    const to = levelForXp(after[skill]);
    if (to > from) out.push({ skill, level: to });
  }
  return out;
}

export function levelUpLine(up: SkillLevelUp): string {
  return `${SKILL_LABELS[up.skill]} is now level ${up.level}.`;
}

/** Forestry level that saves a swing on a tree. */
export const FORESTRY_SHAVE_LEVEL = 3;

/** Swings a Forestry level takes off a tree. Never more than one. */
export function forestrySwingsShaved(level: number): 0 | 1 {
  return level >= FORESTRY_SHAVE_LEVEL ? 1 : 0;
}

/** Share of the fishing track each Fishing level adds to the capture bar. */
export const FISHING_BAR_PER_LEVEL = 0.006;

/** How much longer the capture bar is, as a share of the track. */
export function fishingBarBonus(level: number): number {
  const clamped = Math.max(0, Math.min(MAX_SKILL_LEVEL, Math.trunc(level)));
  return Math.round(clamped * FISHING_BAR_PER_LEVEL * 1000) / 1000;
}
