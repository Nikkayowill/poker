/** Wire types live here because the store behind them is server-only. */

export type AchievementCategory =
  | "hands_played"
  | "hands_won"
  | "net_profit"
  | "biggest_pot_won"
  | "total_chips_won"
  | "duels_won"
  | "puzzles_completed"
  | "levels_gained";

export type AchievementSourceKind = "stat" | "counter" | "live";

export interface AchievementDefinition {
  code: string;
  category: AchievementCategory;
  tier: 1 | 2 | 3;
  sourceKind: AchievementSourceKind;
  metric: string;
  threshold: number;
  rewardGold: number;
  /** A lib/cosmetics/catalog.ts id, or null when the reward is Gold only. */
  rewardCosmeticId: string | null;
  title: string;
  description: string;
  sortOrder: number;
}

export interface AchievementView {
  code: string;
  category: AchievementCategory;
  tier: 1 | 2 | 3;
  title: string;
  description: string;
  progress: number;
  threshold: number;
  rewardGold: number;
  rewardCosmeticId: string | null;
  unlocked: boolean;
  unlockedAt: string | null;
}

export interface AchievementsPayload {
  achievements: AchievementView[];
  unlockedCount: number;
  totalCount: number;
}

export const ACHIEVEMENT_CATEGORY_LABELS: Record<AchievementCategory, string> = {
  hands_played: "Hands played",
  hands_won: "Hands won",
  net_profit: "Net profit",
  biggest_pot_won: "Biggest pot",
  total_chips_won: "Chips won",
  duels_won: "Duels won",
  puzzles_completed: "Brain games",
  levels_gained: "Rank",
};
