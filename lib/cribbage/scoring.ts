import { type Card, pointValue, type ScoreEntry } from "./types";

export function countFifteens(cards: Card[]): number {
  let combinations = 0;
  const values = cards.map((card) => pointValue(card.rank));
  const n = values.length;
  for (let mask = 1; mask < 1 << n; mask += 1) {
    let sum = 0;
    for (let i = 0; i < n; i += 1) {
      if (mask & (1 << i)) sum += values[i];
    }
    if (sum === 15) combinations += 1;
  }
  return combinations * 2;
}

export function countPairs(cards: Card[]): number {
  const counts = new Map<number, number>();
  for (const card of cards) counts.set(card.rank, (counts.get(card.rank) ?? 0) + 1);
  let points = 0;
  for (const count of counts.values()) points += count * (count - 1);
  return points;
}

export function scoreRuns(cards: Card[]): number {
  const counts = new Map<number, number>();
  for (const card of cards) counts.set(card.rank, (counts.get(card.rank) ?? 0) + 1);
  const distinctRanks = [...counts.keys()].sort((a, b) => a - b);

  let bestLength = 0;
  let bestMultiplier = 1;
  let runStart = 0;
  for (let i = 0; i <= distinctRanks.length; i += 1) {
    const broke = i === distinctRanks.length || distinctRanks[i] !== distinctRanks[i - 1] + 1;
    if (!broke) continue;
    const length = i - runStart;
    if (length >= 3 && length > bestLength) {
      bestLength = length;
      bestMultiplier = 1;
      for (let j = runStart; j < i; j += 1) bestMultiplier *= counts.get(distinctRanks[j])!;
    }
    runStart = i;
  }
  return bestLength >= 3 ? bestLength * bestMultiplier : 0;
}

/** A hand's flush needs only its four cards; a crib's needs the starter too. */
export function scoreFlush(hand: Card[], starter: Card, isCrib: boolean): number {
  if (hand.length === 0) return 0;
  const suit = hand[0].suit;
  if (!hand.every((card) => card.suit === suit)) return 0;
  const starterMatches = starter.suit === suit;
  if (isCrib) return starterMatches ? 5 : 0;
  return starterMatches ? 5 : 4;
}

export function scoreNobs(hand: Card[], starter: Card): number {
  return hand.some((card) => card.rank === 11 && card.suit === starter.suit) ? 1 : 0;
}

export function heelsBonus(starter: Card): number {
  return starter.rank === 11 ? 2 : 0;
}

export function scoreHand(
  hand: Card[],
  starter: Card,
  isCrib: boolean,
): { total: number; breakdown: ScoreEntry[] } {
  const all = [...hand, starter];
  const breakdown: ScoreEntry[] = [];

  const fifteens = countFifteens(all);
  if (fifteens > 0) breakdown.push({ label: "15s", points: fifteens });

  const pairs = countPairs(all);
  if (pairs > 0) breakdown.push({ label: "Pairs", points: pairs });

  const runs = scoreRuns(all);
  if (runs > 0) breakdown.push({ label: "Runs", points: runs });

  const flush = scoreFlush(hand, starter, isCrib);
  if (flush > 0) breakdown.push({ label: "Flush", points: flush });

  const nobs = scoreNobs(hand, starter);
  if (nobs > 0) breakdown.push({ label: "His Nobs", points: nobs });

  const total = fifteens + pairs + runs + flush + nobs;
  return { total, breakdown };
}

export function scorePeggingPlay(pile: Card[], card: Card, count: number): { total: number; breakdown: ScoreEntry[] } {
  const played = [...pile, card];
  const breakdown: ScoreEntry[] = [];

  if (count === 15) breakdown.push({ label: "15", points: 2 });
  if (count === 31) breakdown.push({ label: "31", points: 2 });

  let pairRun = 1;
  for (let i = played.length - 2; i >= 0 && played[i].rank === card.rank; i -= 1) pairRun += 1;
  if (pairRun >= 2) breakdown.push({ label: pairRun === 2 ? "Pair" : "Pairs", points: pairRun * (pairRun - 1) });

  let runLength = 0;
  for (let length = played.length; length >= 3; length -= 1) {
    const window = played.slice(played.length - length);
    const ranks = window.map((c) => c.rank);
    const distinct = new Set(ranks);
    if (distinct.size !== length) continue;
    if (Math.max(...ranks) - Math.min(...ranks) === length - 1) {
      runLength = length;
      break;
    }
  }
  if (runLength >= 3) breakdown.push({ label: "Run", points: runLength });

  const total = breakdown.reduce((sum, entry) => sum + entry.points, 0);
  return { total, breakdown };
}
