import type { DomainEvent } from "@/lib/domain-events";

export type MissionEvent = DomainEvent;

export interface MissionSignal {
  metric: string;
  delta: number;
}

function playedSomething(metric: string): MissionSignal[] {
  return [
    { metric, delta: 1 },
    { metric: "games_played_any", delta: 1 },
    { metric: "active_day", delta: 1 },
  ];
}

export function missionSignalsForEvent(event: MissionEvent): MissionSignal[] {
  switch (event.kind) {
    case "poker_hand_played": {
      const signals = playedSomething("poker_hands_played");
      if (event.multiplayer) signals.push({ metric: "multiplayer_hands_played", delta: 1 });
      return signals;
    }
    case "duel_won":
      return playedSomething("duels_won");
    case "cribbage_won":
      return playedSomething("cribbage_hands_won");
    case "sit_and_go_won":
      return playedSomething("sit_and_go_wins");
    case "heads_up_won":
      return playedSomething("heads_up_matches_won");
    case "puzzle_completed":
      return playedSomething("puzzles_completed");
    case "rank_points_gained":
      return event.points > 0 ? [{ metric: "rank_points_gained", delta: event.points }] : [];
  }
}
