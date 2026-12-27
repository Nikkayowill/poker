import type { RandomInt } from "@/lib/game/deck";
import { stakePressure, type StakePressure } from "@/lib/arcade/stake-pressure";

export interface LightsOutRung {
  maxMoves: number;
  multiplier: number;
}

export interface LightsOutBand {
  size: number;
  taps: number;
  slack: readonly [number, number, number];
}

/** Boards are scrambled by tapping `taps` different tiles, so every one is solvable in that many. */
export const LIGHTS_OUT_BANDS: Record<StakePressure, LightsOutBand> = {
  0: { size: 5, taps: 8, slack: [4, 8, 12] },
  1: { size: 6, taps: 10, slack: [2, 3, 7] },
  2: { size: 6, taps: 14, slack: [1, 2, 6] },
  3: { size: 7, taps: 15, slack: [1, 1, 5] },
};

export function lightsOutLadder(band: LightsOutBand): LightsOutRung[] {
  const par = band.taps;
  const ladder: LightsOutRung[] = [
    { maxMoves: par, multiplier: 3 },
    { maxMoves: par + band.slack[0], multiplier: 2 },
    { maxMoves: par + band.slack[1], multiplier: 1.3 },
    { maxMoves: par + band.slack[2], multiplier: 0.8 },
  ];
  return ladder.filter((rung, i) => i === 0 || rung.maxMoves > ladder[i - 1].maxMoves);
}

export function lightsOutBandFor(wager: number): LightsOutBand {
  return LIGHTS_OUT_BANDS[stakePressure(wager)];
}

/** For runs stored before the ladder was copied onto them. */
const LEGACY_LADDER = lightsOutLadder(LIGHTS_OUT_BANDS[0]);
export const LIGHTS_OUT_MAX_SIZE = Math.max(...Object.values(LIGHTS_OUT_BANDS).map((band) => band.size));

function neighbors(index: number, size: number): number[] {
  const row = Math.floor(index / size);
  const col = index % size;
  const result = [index];
  if (row > 0) result.push(index - size);
  if (row < size - 1) result.push(index + size);
  if (col > 0) result.push(index - 1);
  if (col < size - 1) result.push(index + 1);
  return result;
}

function sizeOf(lights: readonly boolean[]): number {
  return Math.round(Math.sqrt(lights.length));
}

export function toggleLightsOut(lights: readonly boolean[], index: number): boolean[] {
  const next = [...lights];
  for (const i of neighbors(index, sizeOf(lights))) next[i] = !next[i];
  return next;
}

export function scrambleLightsOut(randomInt: RandomInt, size: number, taps: number): boolean[] {
  const cells = size * size;
  let lights = Array<boolean>(cells).fill(false);
  while (lights.every((on) => !on)) {
    const order = Array.from({ length: cells }, (_, i) => i);
    lights = Array<boolean>(cells).fill(false);
    for (let i = 0; i < taps; i++) {
      const j = i + randomInt(cells - i);
      [order[i], order[j]] = [order[j], order[i]];
      lights = toggleLightsOut(lights, order[i]);
    }
  }
  return lights;
}

export function wagerMultiplierForMoves(moves: number, ladder: readonly LightsOutRung[] = LEGACY_LADDER): number {
  return ladder.find((rung) => moves <= rung.maxMoves)?.multiplier ?? 0;
}

function moveCap(ladder: readonly LightsOutRung[]): number {
  return ladder[ladder.length - 1].maxMoves;
}

export type BrainLightsOutStatus = "active" | "won" | "lost";

export interface BrainLightsOutAttempt {
  wager: number;
  pressure?: StakePressure;
  ladder?: LightsOutRung[];
  lights: boolean[];
  moves: number;
  status: BrainLightsOutStatus;
  startedAt: string;
  finishedAt: string | null;
}

export function startBrainLightsOut(randomInt: RandomInt, wager: number, now: Date): BrainLightsOutAttempt {
  const pressure = stakePressure(wager);
  const band = lightsOutBandFor(wager);
  return {
    wager,
    pressure,
    ladder: lightsOutLadder(band),
    lights: scrambleLightsOut(randomInt, band.size, band.taps),
    moves: 0,
    status: "active",
    startedAt: now.toISOString(),
    finishedAt: null,
  };
}

export function tapBrainLightsOut(attempt: BrainLightsOutAttempt, index: number, now: Date): BrainLightsOutAttempt {
  if (attempt.status !== "active" || !Number.isInteger(index) || index < 0 || index >= attempt.lights.length) return attempt;

  const lights = toggleLightsOut(attempt.lights, index);
  const moves = attempt.moves + 1;
  const cleared = lights.every((on) => !on);
  if (cleared) return { ...attempt, lights, moves, status: "won", finishedAt: now.toISOString() };
  if (moves >= moveCap(attempt.ladder ?? LEGACY_LADDER)) return { ...attempt, lights, moves, status: "lost", finishedAt: now.toISOString() };
  return { ...attempt, lights, moves };
}

export function resignBrainLightsOut(attempt: BrainLightsOutAttempt, now: Date): BrainLightsOutAttempt {
  if (attempt.status !== "active") return attempt;
  return { ...attempt, status: "lost", finishedAt: now.toISOString() };
}

export function brainLightsOutPayout(
  attempt: Pick<BrainLightsOutAttempt, "wager" | "status" | "moves" | "ladder">,
): number {
  if (attempt.status !== "won") return 0;
  return Math.round(attempt.wager * wagerMultiplierForMoves(attempt.moves, attempt.ladder ?? LEGACY_LADDER));
}

export interface BrainLightsOutSnapshot {
  id: string;
  wager: number;
  version: number;
  status: BrainLightsOutStatus;
  size: number;
  lights: boolean[];
  moves: number;
  maxMoves: number;
  par: number;
  ladder: LightsOutRung[];
  payout: number;
}

export function toBrainLightsOutSnapshot(
  attempt: BrainLightsOutAttempt,
  meta: { id: string; version: number },
): BrainLightsOutSnapshot {
  const ladder = attempt.ladder ?? LEGACY_LADDER;
  return {
    id: meta.id,
    wager: attempt.wager,
    version: meta.version,
    status: attempt.status,
    size: sizeOf(attempt.lights),
    lights: [...attempt.lights],
    moves: attempt.moves,
    maxMoves: moveCap(ladder),
    par: ladder[0].maxMoves,
    ladder: ladder.map((rung) => ({ ...rung })),
    payout: brainLightsOutPayout(attempt),
  };
}
