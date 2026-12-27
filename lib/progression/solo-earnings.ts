import { STAKE_PRESSURE_LABELS } from "@/lib/arcade/stake-pressure";

export const RANK_POINTS_PER_WIN = 50;

export interface BandTotals {
  wins: number;
  losses: number;
  /** Gold staked across all of them. */
  staked: number;
  /** Gold paid back across all of them. */
  paidOut: number;
}

export const EMPTY_BAND: BandTotals = { wins: 0, losses: 0, staked: 0, paidOut: 0 };

export type EarningsByBand = Readonly<Record<number, BandTotals>>;

export const TOP_BAND_RANK_WEIGHT = 10;

export function bandRankWeight(band: number): number {
  const top = stakeBandIndexes().length - 1;
  if (top <= 0) return 1;
  const clamped = Math.min(top, Math.max(0, Math.floor(band)));
  return TOP_BAND_RANK_WEIGHT ** (clamped / top);
}

/** Gold made over the stake in one band. Negative when the band is down. */
export function bandNet(totals: BandTotals): number {
  return totals.paidOut - totals.staked;
}

export function weightedWins(byBand: EarningsByBand): number {
  let sum = 0;
  for (const [band, totals] of Object.entries(byBand)) sum += totals.wins * RANK_POINTS_PER_WIN * bandRankWeight(Number(band));
  return sum;
}

/** Losses and stake size do not count, so rank only climbs. */
export function rankPointsFrom(base: number, byBand: EarningsByBand): number {
  return Math.max(0, Math.floor(base + weightedWins(byBand)));
}

export function withoutResult(byBand: EarningsByBand, band: number, wager: number, payout: number): EarningsByBand {
  const current = byBand[band] ?? EMPTY_BAND;
  const won = payout > 0;
  return {
    ...byBand,
    [band]: {
      wins: Math.max(0, current.wins - (won ? 1 : 0)),
      losses: Math.max(0, current.losses - (won ? 0 : 1)),
      staked: Math.max(0, current.staked - wager),
      paidOut: Math.max(0, current.paidOut - payout),
    },
  };
}

export interface BandShare {
  band: number;
  label: string;
  wins: number;
  losses: number;
  staked: number;
  paidOut: number;
  net: number;
  /** This band's share of all Gold paid out, 0..1. 0 for everyone when nothing has been paid. */
  share: number;
}

export interface DifficultyGauge {
  /** The paid-out-weighted average band, 0 (Easy) to bands-1 (the top band). Null with nothing paid yet. */
  average: number | null;
  /** `average` as 0..1 for a needle. Null with nothing paid yet. */
  needle: number | null;
  /** The label of the band nearest the average, or null with nothing paid yet. */
  label: string | null;
}

export interface SoloEarningsSummary {
  wins: number;
  losses: number;
  /** Gold staked across every settled solo wager. */
  totalStaked: number;
  /** Gold earned: everything solo wagers have paid back. */
  totalPaidOut: number;
  net: number;
  bands: BandShare[];
  difficulty: DifficultyGauge;
}

/** The band indexes the app has, in order, read off the labels so a new band appears here by itself. */
export function stakeBandIndexes(): number[] {
  return Object.keys(STAKE_PRESSURE_LABELS)
    .map(Number)
    .sort((a, b) => a - b);
}

export function summarizeSoloEarnings(byBand: EarningsByBand): SoloEarningsSummary {
  const indexes = stakeBandIndexes();
  const labels = STAKE_PRESSURE_LABELS as Record<number, string>;
  const totalPaidOut = indexes.reduce((sum, band) => sum + (byBand[band]?.paidOut ?? 0), 0);

  const bands: BandShare[] = indexes.map((band) => {
    const totals = byBand[band] ?? EMPTY_BAND;
    return {
      band,
      label: labels[band],
      wins: totals.wins,
      losses: totals.losses,
      staked: totals.staked,
      paidOut: totals.paidOut,
      net: bandNet(totals),
      share: totalPaidOut > 0 ? totals.paidOut / totalPaidOut : 0,
    };
  });

  const top = indexes[indexes.length - 1] ?? 0;
  const average = totalPaidOut > 0 ? bands.reduce((sum, entry) => sum + entry.band * entry.share, 0) : null;
  const nearest = average === null ? null : bands.reduce((best, entry) => (Math.abs(entry.band - average) < Math.abs(best.band - average) ? entry : best));

  return {
    wins: bands.reduce((sum, entry) => sum + entry.wins, 0),
    losses: bands.reduce((sum, entry) => sum + entry.losses, 0),
    totalStaked: bands.reduce((sum, entry) => sum + entry.staked, 0),
    totalPaidOut,
    net: totalPaidOut - bands.reduce((sum, entry) => sum + entry.staked, 0),
    bands,
    difficulty: {
      average,
      needle: average === null ? null : top > 0 ? average / top : 0,
      label: nearest ? nearest.label : null,
    },
  };
}
