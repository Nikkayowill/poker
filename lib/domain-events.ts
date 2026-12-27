export type DomainEvent =
  | { kind: "poker_hand_played"; multiplayer: boolean }
  | { kind: "duel_won" }
  | { kind: "cribbage_won" }
  | { kind: "sit_and_go_won" }
  | { kind: "heads_up_won" }
  | { kind: "puzzle_completed" }
  | { kind: "rank_points_gained"; points: number };
