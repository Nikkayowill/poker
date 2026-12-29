import type { StakesTier } from "./tiers";

export type Suit = "clubs" | "diamonds" | "hearts" | "spades";
export type Rank =
  | "2" | "3" | "4" | "5" | "6" | "7" | "8"
  | "9" | "10" | "J" | "Q" | "K" | "A";

export interface Card {
  rank: Rank;
  suit: Suit;
}

export type Street = "preflop" | "flop" | "turn" | "river" | "showdown";
export type SeatStatus = "active" | "folded" | "all-in" | "out";
/** "complete" is the rest between hands. "archived" is the only closed state. */
export type GameStatus = "playing" | "complete" | "archived";
export type BotPersonality = "MANIAC" | "ROCK" | "CALLING_STATION" | "LAG" | "NIT" | "TAG";

export interface Seat {
  id: string;
  name: string;
  initials: string;
  accent: string;
  avatarUrl: string | null;
  avatarPreset: string;
  avatarCosmetic: string;
  cardBackCosmetic: string;
  chipDesigns?: Partial<Record<number, string>>;
  adminBadge?: boolean;
  position: number;
  isHuman: boolean;
  /** The session token of the human seated here; null for an open/bot seat. Never sent to clients. */
  ownerToken: string | null;
  /**
   * A registered human's durable identity, so players can act on each other without the client ever holding
   * `ownerToken`, which is the session itself. Null for bots, open seats and guests.
   */
  profileId: string | null;
  /** Must be persisted: deriving it on load would revert a rotated bot's face. Null on a human seat. */
  botIdentity: number | null;
  personality: BotPersonality | null;
  stack: number;
  status: SeatStatus;
  holeCards: Card[];
  streetBet: number;
  committed: number;
  acted: boolean;
  /** Needed for the reopening rule: one short all-in does not let a player who already acted raise again. */
  actedAtBet: number | null;
  lastAction: string | null;
  /** Expired human clocks in a row. Any real action resets it. */
  missedTurns: number;
  /** Voluntarily put in pot preflop. Posting a blind does not count. */
  vpip: boolean;
  reseatEligibleAt: string | null;
  /** Streets in a row this bot has bluffed in this hand. */
  bluffStreak?: number;
}

/** Keyed by `ownerToken` so it covers guests. Never sent to clients. */
interface OpponentRead {
  hands: number;
  vpipHands: number;
  raisesFaced: number;
  foldsToRaise: number;
}

interface TournamentState {
  format: "sit_and_go" | "heads_up";
  /** The Gold entry fee every seat paid; also this table's prize pool contribution per seat. */
  entryFee: number;
  startingStack: number;
  blindLevel: number;
  /** The hand number on which only one funded seat remained; null while the table is still live. */
  finishedAtHand: number | null;
  /** The winning seat's profile id, set in the same pass that detects finishedAtHand. Null until the table is decided. */
  winnerProfileId: string | null;
}

export interface Winner {
  seatId: string;
  name: string;
  amount: number;
  hand: string;
  /** Null unless there was a real showdown: an uncontested winner's five would expose cards nobody saw. */
  bestFive: Card[] | null;
}

export interface LogEntry {
  id: string;
  text: string;
  at: string;
  kind: "deal" | "action" | "win";
}

export interface GameState {
  id: string;
  /** Session token of whoever created the table; kept for auditing only, never an authorization check. */
  hostToken: string;
  isPrivate: boolean;
  /** Shareable join code for private tables; null for public (quick-play) tables. */
  roomCode: string | null;
  tier: StakesTier;
  rake: number;
  version: number;
  status: GameStatus;
  street: Street;
  handNumber: number;
  buttonPosition: number;
  smallBlind: number;
  bigBlind: number;
  currentPlayer: number | null;
  turnStartedAt: string | null;
  turnDeadlineAt: string | null;
  /** Null while a hand is in play and on a table that cannot continue. */
  nextHandAt: string | null;
  currentBet: number;
  minRaise: number;
  pot: number;
  deck: Card[];
  community: Card[];
  seats: Seat[];
  winners: Winner[];
  log: LogEntry[];
  message: string;
  createdAt: string;
  updatedAt: string;
  tournament: TournamentState | null;
  opponentReads?: Record<string, OpponentRead>;
}

export type PlayerAction =
  | { type: "fold" }
  | { type: "check" }
  | { type: "call" }
  | { type: "raise"; amount: number }
  | { type: "all-in" }
  | { type: "next-hand" }
  | { type: "leave-seat" }
  | { type: "rebuy"; amount: number };

export type PreActionType = "fold" | "check" | "call";

export interface LegalActions {
  canFold: boolean;
  canCheck: boolean;
  canCall: boolean;
  canRaise: boolean;
  canAllIn: boolean;
  toCall: number;
  callAmount: number;
  minRaiseTo: number;
  maxRaiseTo: number;
}

export interface PublicSeat extends Omit<Seat, "holeCards" | "ownerToken" | "personality" | "bluffStreak"> {
  holeCards: Array<Card | null>;
  /** Beginner-facing made-hand label, populated only for the requesting player's seat. */
  handLabel: string | null;
  isDealer: boolean;
  isCurrent: boolean;
  isSmallBlind: boolean;
  isBigBlind: boolean;
  /** Whether the requesting session owns this seat. Never expose the raw ownerToken to any client. */
  isMine: boolean;
  isOpen: boolean;
}

export interface GameSnapshot
  extends Omit<GameState, "deck" | "hostToken" | "seats" | "opponentReads"> {
  seats: PublicSeat[];
  legalActions: LegalActions | null;
  isSeated: boolean;
}
