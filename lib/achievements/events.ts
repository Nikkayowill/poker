import type { DomainEvent } from "@/lib/domain-events";

export interface AchievementCounterSignal {
  metric: string;
  delta: number;
}

export function achievementCountersForEvent(event: DomainEvent): AchievementCounterSignal[] {
  switch (event.kind) {
    case "duel_won":
      return [{ metric: "duels_won", delta: 1 }];
    case "cribbage_won":
      return [{ metric: "cribbage_hands_won", delta: 1 }];
    case "sit_and_go_won":
      return [{ metric: "sit_and_go_wins", delta: 1 }];
    case "heads_up_won":
      return [{ metric: "heads_up_matches_won", delta: 1 }];
    case "puzzle_completed":
      return [{ metric: "puzzles_completed", delta: 1 }];
    case "poker_hand_played":
    case "rank_points_gained":
      return [];
  }
}
