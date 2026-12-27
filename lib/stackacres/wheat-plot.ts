/** LEGACY wheat plots. They live in `homestead_wheat_plots`, which the harvest sweep must never reach. */

export const WHEAT_SEED_COST = 3;
export const WHEAT_DURATION_MS = 5 * 60 * 1000;
export const WHEAT_YIELD_QUANTITY = 4;

export const WHEAT_PLOT_CAP = 3;

export interface StackAcresWheatPlotRow {
  id: string;
  startedAt: string;
  readyAt: string;
  version: number;
}

export function isWheatPlotReady(row: Pick<StackAcresWheatPlotRow, "readyAt">, now: Date): boolean {
  const ready = Date.parse(row.readyAt);
  return Number.isFinite(ready) && ready <= now.getTime();
}

export function wheatPlotProgress(
  row: Pick<StackAcresWheatPlotRow, "startedAt" | "readyAt">,
  now: Date,
): number {
  const started = Date.parse(row.startedAt);
  const ready = Date.parse(row.readyAt);
  if (!Number.isFinite(started) || !Number.isFinite(ready) || ready <= started) return 1;
  return Math.min(1, Math.max(0, (now.getTime() - started) / (ready - started)));
}

export interface StackAcresWheatPlotSnapshot {
  id: string;
  startedAt: string;
  readyAt: string;
  ready: boolean;
  progress: number;
}

export function toWheatPlotSnapshot(
  row: StackAcresWheatPlotRow,
  now: Date,
): StackAcresWheatPlotSnapshot {
  return {
    id: row.id,
    startedAt: row.startedAt,
    readyAt: row.readyAt,
    ready: isWheatPlotReady(row, now),
    progress: wheatPlotProgress(row, now),
  };
}
