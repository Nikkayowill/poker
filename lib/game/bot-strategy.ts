/** How a bot decides. It sees only its own cards and what the table shows. */
import { compareScores, evaluateHand } from "./evaluator";
import type { BotPersonality, Card, GameState, LegalActions, Rank } from "./types";
import { DECK_TEMPLATE } from "./deck";
import { getLegalActions, nextSeat, secureRandom, type TurnAction } from "./table-rules";

type BotRandom = () => number;

const personalityProfiles: Record<
  BotPersonality,
  {
    aggression: number;
    callTolerance: number;
    equityAdjustment: number;
    slowPlayFrequency: number;
    postflopBetSizes: number[];
    trashContinueChance: number;
    shoveEquityDiscount: number;
    limperPunishBonus: number;
  }
> = {
  MANIAC: {
    aggression: 0.72,
    callTolerance: 0.08,
    equityAdjustment: 0.02,
    slowPlayFrequency: 0.06,
    postflopBetSizes: [0.6, 0.75, 0.9, 1.25],
    trashContinueChance: 0.38,
    shoveEquityDiscount: 0.08,
    limperPunishBonus: 0,
  },
  ROCK: {
    aggression: 0.5,
    callTolerance: 0,
    equityAdjustment: -0.005,
    slowPlayFrequency: 0.18,
    postflopBetSizes: [0.33, 0.5, 0.66, 0.75, 1],
    trashContinueChance: 0.14,
    shoveEquityDiscount: 0,
    limperPunishBonus: 0.18,
  },
  CALLING_STATION: {
    aggression: 0.14,
    callTolerance: 0.18,
    equityAdjustment: 0,
    slowPlayFrequency: 0.12,
    postflopBetSizes: [0.4, 0.5, 0.66],
    trashContinueChance: 0.55,
    shoveEquityDiscount: 0,
    limperPunishBonus: 0,
  },
  LAG: {
    aggression: 0.62,
    callTolerance: 0.06,
    equityAdjustment: 0,
    slowPlayFrequency: 0.1,
    postflopBetSizes: [0.5, 0.66, 0.85, 1.1],
    trashContinueChance: 0.3,
    shoveEquityDiscount: 0.03,
    limperPunishBonus: 0.1,
  },
  NIT: {
    aggression: 0.34,
    callTolerance: -0.04,
    equityAdjustment: -0.01,
    slowPlayFrequency: 0.25,
    postflopBetSizes: [0.33, 0.5, 0.66],
    trashContinueChance: 0.03,
    shoveEquityDiscount: 0,
    limperPunishBonus: 0.06,
  },
  TAG: {
    aggression: 0.55,
    callTolerance: 0.02,
    equityAdjustment: 0,
    slowPlayFrequency: 0.12,
    postflopBetSizes: [0.5, 0.66, 0.75, 1],
    trashContinueChance: 0.1,
    shoveEquityDiscount: 0.01,
    limperPunishBonus: 0.16,
  },
};

type PreflopHandTier = "premium" | "strong" | "playable" | "speculative" | "trash";

const rankOrder: Record<Rank, number> = {
  "2": 2,
  "3": 3,
  "4": 4,
  "5": 5,
  "6": 6,
  "7": 7,
  "8": 8,
  "9": 9,
  "10": 10,
  J: 11,
  Q: 12,
  K: 13,
  A: 14,
};

const premiumPreflopHands = new Set(["AA", "KK", "QQ", "JJ", "AKs", "AKo"]);
const strongPreflopHands = new Set(["TT", "99", "AQs", "AQo", "AJs", "KQs"]);
const playablePreflopHands = new Set([
  "88", "77", "66", "55", "44", "33", "22",
  "ATs", "A9s", "A8s", "A7s", "A6s", "A5s", "A4s", "A3s", "A2s",
  "KJs", "KTs", "QJs", "QTs", "JTs", "T9s", "98s", "87s", "76s",
  "AJo", "KQo",
]);
const speculativePreflopHands = new Set([
  "K9s", "Q9s", "J9s", "T8s", "97s", "86s", "75s", "65s", "54s",
  "ATo", "KJo", "QJo", "JTo",
]);

function preflopKey([first, second]: Card[]): string {
  if (!first || !second) return "";
  if (first.rank === second.rank) return `${first.rank}${second.rank}`;
  const [high, low] = rankOrder[first.rank] >= rankOrder[second.rank]
    ? [first, second]
    : [second, first];
  return `${high.rank}${low.rank}${first.suit === second.suit ? "s" : "o"}`;
}

function preflopHandTier(holeCards: Card[]): PreflopHandTier {
  const key = preflopKey(holeCards);
  if (premiumPreflopHands.has(key)) return "premium";
  if (strongPreflopHands.has(key)) return "strong";
  if (playablePreflopHands.has(key)) return "playable";
  if (speculativePreflopHands.has(key)) return "speculative";
  return "trash";
}

const cardKey = (card: Card) => `${card.rank}:${card.suit}`;
const clampUnit = (value: number) => Math.max(0, Math.min(1, value));
const BOT_BLUFF_FREQUENCY = 0.05;

function drawUnknownCard(pool: Card[], random: BotRandom): Card {
  const roll = clampUnit(random());
  const index = Math.min(pool.length - 1, Math.floor(roll * pool.length));
  return pool.splice(index, 1)[0];
}

/** Uses only what the bot may know: its own cards, the board and the number of opponents. */
export function estimateBotEquity(
  state: GameState,
  seatIndex: number,
  simulations = 56,
  random: BotRandom = secureRandom,
): number {
  const seat = state.seats[seatIndex];
  if (seat.holeCards.length !== 2) return 0;

  const opponents = state.seats.filter(
    (candidate, index) =>
      index !== seatIndex
      && candidate.status !== "folded"
      && candidate.status !== "out",
  ).length;
  if (opponents === 0) return 1;

  const known = new Set([...seat.holeCards, ...state.community].map(cardKey));
  const unknown = DECK_TEMPLATE.filter((card) => !known.has(cardKey(card)));
  let equity = 0;

  for (let simulation = 0; simulation < simulations; simulation += 1) {
    const pool = [...unknown];
    const opponentHands = Array.from({ length: opponents }, () => [
      drawUnknownCard(pool, random),
      drawUnknownCard(pool, random),
    ]);
    const board = [...state.community];
    while (board.length < 5) board.push(drawUnknownCard(pool, random));

    const heroScore = evaluateHand([...seat.holeCards, ...board]);
    let tiedWinners = 1;
    let beaten = false;
    opponentHands.forEach((hand) => {
      const comparison = compareScores(evaluateHand([...hand, ...board]), heroScore);
      if (comparison > 0) beaten = true;
      else if (comparison === 0) tiedWinners += 1;
    });
    if (!beaten) equity += 1 / tiedWinners;
  }

  return equity / Math.max(1, simulations);
}

function positionAdvantage(state: GameState, seatIndex: number): number {
  const order: number[] = [];
  let cursor = state.buttonPosition;
  for (let count = 0; count < state.seats.length; count += 1) {
    const next = nextSeat(
      state,
      cursor,
      (seat) => seat.status !== "folded" && seat.status !== "out",
    );
    if (next === null || order.includes(next)) break;
    order.push(next);
    cursor = next;
  }
  const position = order.indexOf(seatIndex);
  return position < 0 || order.length < 2 ? 0.5 : position / (order.length - 1);
}

function botRaiseCaps(state: GameState, legal: LegalActions): { potSizedCap: number; nonAllInCap: number } {
  const potSizedCap = state.currentBet === 0
    ? Math.max(state.bigBlind, state.pot)
    : state.currentBet + state.pot + legal.toCall;
  const nonAllInCap = legal.maxRaiseTo - Math.min(state.bigBlind, legal.maxRaiseTo);
  return { potSizedCap, nonAllInCap };
}

function botRaiseTarget(
  state: GameState,
  legal: LegalActions,
  style: (typeof personalityProfiles)[BotPersonality],
  random: BotRandom,
): number {
  let target: number;
  if (state.street === "preflop") {
    const limpers = state.seats.filter(
      (seat) => seat.vpip && seat.streetBet === state.currentBet,
    ).length;
    target = state.currentBet <= state.bigBlind
      ? state.bigBlind * (2.25 + random() * 0.9 + limpers)
      : state.currentBet * (2.35 + random() * 0.75);
  } else {
    const sizes = style.postflopBetSizes;
    const fraction = sizes[Math.min(sizes.length - 1, Math.floor(clampUnit(random()) * sizes.length))];
    const potAfterCall = Math.max(state.bigBlind, state.pot + legal.toCall);
    target = state.currentBet === 0
      ? potAfterCall * fraction
      : state.currentBet + Math.max(state.minRaise, potAfterCall * fraction);
  }

  const rounded = Math.max(
    legal.minRaiseTo,
    Math.round(target / state.bigBlind) * state.bigBlind,
  );
  const { potSizedCap, nonAllInCap } = botRaiseCaps(state, legal);
  return Math.min(potSizedCap, nonAllInCap, rounded);
}

/** The random source is injectable so tests can exercise exact branches. */
export function chooseBotAction(
  state: GameState,
  seatIndex: number,
  random: BotRandom = secureRandom,
): TurnAction {
  const legal = getLegalActions(state, seatIndex);
  const seat = state.seats[seatIndex];
  const style = personalityProfiles[seat.personality ?? "ROCK"];
  const liveOpponents = state.seats.filter(
    (candidate, index) =>
      index !== seatIndex
      && candidate.status !== "folded"
      && candidate.status !== "out",
  );
  const opponents = Math.max(1, liveOpponents.length);
  const allInOpponents = liveOpponents.filter((candidate) => candidate.status === "all-in").length;
  const baselineEquity = 1 / (opponents + 1);
  const rawEquity = estimateBotEquity(state, seatIndex, 56, random);
  const position = positionAdvantage(state, seatIndex);
  const effectiveEquity = clampUnit(
    rawEquity
      + style.equityAdjustment
      + (position - 0.5) * (state.street === "preflop" ? 0.08 : 0.045),
  );
  const potOdds = legal.toCall / Math.max(1, state.pot + legal.toCall);
  const decisionRoll = random();
  const startingTier = preflopHandTier(seat.holeCards);
  const tierStrength: Record<PreflopHandTier, number> = {
    premium: 4,
    strong: 3,
    playable: 2,
    speculative: 1,
    trash: 0,
  };
  const preflopStrength = tierStrength[startingTier];
  const multiwayRiskPremium = Math.min(
    0.24,
    Math.max(0, opponents - 1) * 0.025 + allInOpponents * 0.065,
  );

  const soleHumanOpponent = liveOpponents.length === 1 && liveOpponents[0].isHuman
    ? liveOpponents[0]
    : null;
  const opponentRead = soleHumanOpponent?.ownerToken
    ? state.opponentReads?.[soleHumanOpponent.ownerToken]
    : undefined;
  const hasReliableRead = Boolean(opponentRead) && opponentRead!.raisesFaced >= 6;
  const readTilt = hasReliableRead
    ? opponentRead!.foldsToRaise / opponentRead!.raisesFaced - 0.5
    : 0;

  const valueRaiseThreshold = Math.max(
    baselineEquity + 0.12 - style.aggression * 0.035 - Math.max(0, -readTilt) * 0.05,
    potOdds + 0.12 + multiwayRiskPremium,
  );
  const hasValueRaise = effectiveEquity >= valueRaiseThreshold;

  const adaptiveBluffFrequency = clampUnit(BOT_BLUFF_FREQUENCY + Math.max(0, readTilt) * 0.3);
  const priorBluffStreak = seat.bluffStreak ?? 0;
  const isContinuingBluffLine = priorBluffStreak > 0
    && state.street !== "preflop"
    && effectiveEquity < baselineEquity + 0.1;
  const barrelFrequency = Math.max(0.08, 0.5 - priorBluffStreak * 0.18);
  const bluffWindow = isContinuingBluffLine
    ? decisionRoll < barrelFrequency
    : position >= 0.58
      && effectiveEquity < baselineEquity + 0.04
      && decisionRoll < adaptiveBluffFrequency;
  const trashContinueRoll = decisionRoll < style.trashContinueChance;
  const preflopLimpers = state.street === "preflop"
    ? state.seats.filter((candidate) => candidate.vpip && candidate.streetBet === state.currentBet).length
    : 0;
  const { potSizedCap, nonAllInCap } = botRaiseCaps(state, legal);
  const shouldRaise = legal.canRaise
    && (hasValueRaise || bluffWindow)
    && legal.minRaiseTo <= Math.min(potSizedCap, nonAllInCap)
    && decisionRoll < Math.min(
      0.96,
      style.aggression
        + Math.max(0, effectiveEquity - baselineEquity)
        + (preflopLimpers > 0 ? style.limperPunishBonus : 0),
    );

  // The single exit, so seat.bluffStreak always matches what the bot did.
  const decideAction = (): TurnAction => {
    if (legal.toCall > 0) {
      if (
        state.street === "preflop"
        && startingTier === "trash"
        && !bluffWindow
        && !trashContinueRoll
      ) {
        return { type: "fold" };
      }

      const stackInBigBlinds = seat.stack / Math.max(1, state.bigBlind);
      const criticallyShort = stackInBigBlinds < 10;
      const potIsMassive = state.pot >= seat.stack;
      const preflopShove = state.street === "preflop"
        && (
          (criticallyShort && preflopStrength >= (stackInBigBlinds < 6 ? 2 : 3))
          || (potIsMassive && startingTier === "premium")
        );
      const postflopShove = state.street !== "preflop"
        && (
          (
            criticallyShort
            && effectiveEquity >= potOdds + multiwayRiskPremium + 0.18 - style.shoveEquityDiscount
          )
          || (
            potIsMassive
            && effectiveEquity >= (opponents > 1 ? 0.9 : 0.82) - style.shoveEquityDiscount
          )
        );
      if (
        legal.canAllIn
        && (preflopShove || postflopShove)
        && decisionRoll < Math.min(0.9, style.aggression + 0.08)
      ) {
        return { type: "all-in" };
      }
      if (shouldRaise && decisionRoll >= style.slowPlayFrequency) {
        return { type: "raise", amount: botRaiseTarget(state, legal, style, random) };
      }
      if (
        effectiveEquity + style.callTolerance < potOdds + multiwayRiskPremium
        || (
          state.street === "preflop"
          && allInOpponents > 0
          && preflopStrength < (allInOpponents > 1 ? 4 : 3)
        )
      ) {
        return { type: "fold" };
      }
      return legal.canCall ? { type: "call" } : { type: "fold" };
    }

    if (
      state.street === "preflop"
      && startingTier === "trash"
      && !bluffWindow
      && !trashContinueRoll
    ) {
      return legal.canCheck ? { type: "check" } : { type: "fold" };
    }
    if (shouldRaise && decisionRoll >= style.slowPlayFrequency) {
      return { type: "raise", amount: botRaiseTarget(state, legal, style, random) };
    }
    return legal.canCheck ? { type: "check" } : { type: "fold" };
  };

  const chosen = decideAction();
  const isAggressive = chosen.type === "raise" || chosen.type === "all-in";
  seat.bluffStreak = isAggressive && !hasValueRaise ? priorBluffStreak + 1 : 0;
  return chosen;
}
