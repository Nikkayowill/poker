/**
 * The farmer's own skills. The server writes XP inside the action that did the work, and levels never change unit prices.
 */

export const SKILL_IDS = ["farming", "forestry", "fishing", "husbandry", "hunting", "fitness"] as const;
export type SkillId = (typeof SKILL_IDS)[number];

const SKILL_LABELS: Readonly<Record<SkillId, string>> = {
  farming: "Farming",
  forestry: "Forestry",
  fishing: "Fishing",
  husbandry: "Husbandry",
  hunting: "Hunting",
  fitness: "Fitness",
};

const SKILL_BLURBS: Readonly<Record<SkillId, string>> = {
  farming: "Learned by watering and bringing in crops. Each level adds 0.5 percentage points to your chance of extra crops.",
  forestry: "Learned with the axe and the pick. From level 3, trees take one swing less.",
  fishing: "Learned by landing fish from a bank, dock or pier. Each level makes your bar a little longer.",
  husbandry: "Learned by feeding and collecting from animals. Each level adds 0.5 percentage points to your chance of extra animal goods.",
  hunting: "Learned in the Deep Woods, one clean shot at a time. Each level steadies your aim, and level 4 lets you buy the rifle.",
  fitness: "Trained at the Community Gym. Each level takes 5% off the energy hard work costs.",
};

export const MAX_SKILL_LEVEL = 10;

function isSkillId(value: unknown): value is SkillId {
  return typeof value === "string" && (SKILL_IDS as readonly string[]).includes(value);
}

export type SkillXp = Readonly<Record<SkillId, number>>;

export const NO_SKILL_XP: SkillXp = { farming: 0, forestry: 0, fishing: 0, husbandry: 0, hunting: 0, fitness: 0 };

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
  readonly blurb: string;
  readonly level: number;
  readonly xp: number;
  readonly intoLevel: number;
  readonly levelSpan: number;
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

export function parseSkillXp(rows: readonly { skill: unknown; xp: unknown }[]): SkillXp {
  const out: Record<SkillId, number> = { ...NO_SKILL_XP };
  for (const row of rows) {
    if (!isSkillId(row.skill)) continue;
    const xp = Number(row.xp);
    if (Number.isFinite(xp) && xp > 0) out[row.skill] = Math.trunc(xp);
  }
  return out;
}

export const SKILL_XP = {
  swing: 1,
  finishingSwing: 2,
  fish: 5,
  water: 1,
  harvest: 1,
  feed: 1,
  collect: 1,
} as const;

interface SkillLevelUp {
  readonly skill: SkillId;
  readonly level: number;
}

/** The higher of two readings, skill by skill. */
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
  const reward = up.skill === "farming" ? "Better odds of extra crops."
    : up.skill === "husbandry" ? "Better odds of extra animal goods."
    : up.skill === "fishing" ? "Your fishing bar is wider." : "";
  return `${SKILL_LABELS[up.skill]} is now level ${up.level}.${reward ? " " + reward : ""}`;
}

const FORESTRY_SHAVE_LEVEL = 3;

export function forestrySwingsShaved(level: number): 0 | 1 {
  return level >= FORESTRY_SHAVE_LEVEL ? 1 : 0;
}

// Make the first improvement visible at three fish. The top bar still gains 6% of the track.
const FISHING_BAR_PER_LEVEL = 0.005;

export function fishingBarBonus(level: number): number {
  const clamped = Math.max(0, Math.min(MAX_SKILL_LEVEL, Math.trunc(level)));
  return clamped ? Math.round((0.01 + clamped * FISHING_BAR_PER_LEVEL) * 1000) / 1000 : 0;
}
