/**
 * Two populations that never mix: permanent chips (the pot and standing bets) are pure layout and never move;
 * flying chips are temporary and vanish on landing.
 */

import { CHIP_RADIUS, type Vec3 } from "../scene-config";
import { racetrackChipSpace, type ChipSpace } from "../chip-space";
import { seatAngle } from "../seat-ring";
import { betStyleMotion, DEFAULT_BET_STYLE, type BetAnimationStyle } from "../bet-style";
import {
  betSlots,
  chipBreakdown,
  MAX_BET_CHIPS,
  MAX_POT_CHIPS,
  MAX_POT_COLUMNS,
  pileSlots,
  spraySequence,
  spreadSlots,
  type StackSlot,
} from "./chip-stack";
import {
  arcLift,
  deformation,
  flightDrift,
  flightRoll,
  hasLanded,
  MOTION,
  springCurve,
  sprayDurationMs,
  type ChipMoveKind,
  type MotionProfile,
} from "./chip-motion";
import { chipMetrics, flightVariance, type FlightVariance } from "./chip-spec";

const GOLDEN_ANGLE_RAD = 2.39996;

export interface RenderChip {
  denomination: number;
  position: Vec3;
  stackIndex: number;
  seed: number;
  airborne: boolean;
  lift: number;
  driftXPx: number;
  driftYPx: number;
  rollRad: number;
  scaleX: number;
  scaleY: number;
  opacity: number;
  ownerSlot?: number;
}

interface PermanentChip {
  chip: RenderChip;
  visible: boolean;
  carrier: Flight | null;
}

interface Flight {
  chip: RenderChip;
  from: Vec3;
  to: Vec3;
  fromStack: number;
  toStack: number;
  profile: MotionProfile;
  arcPeak: number;
  variance: FlightVariance;
  elapsedMs: number;
  delayMs: number;
  onArrive?: () => void;
  landed: boolean;
  visibleBeforeLaunch: boolean;
  linger?: { holdMs: number; fadeMs: number; elapsedMs: number };
}

const PILE_DROP_RADII = 4;
const BET_DROP_RADII = 2.6;

const MAX_SPRAY_CHIPS = 10;
const MAX_PAYOUT_CHIPS = 12;

const PAYOUT_LAUNCH_WINDOW_MS = 320;

const PAYOUT_HOLD_MS = 700;
const PAYOUT_FADE_MS = 400;

export class ChipScene {
  private readonly pile = new Map<string, PermanentChip>();
  private readonly bets = new Map<string, PermanentChip>();
  private readonly flights: Flight[] = [];
  private paying = false;
  private space: ChipSpace = racetrackChipSpace();
  private betStyle: BetAnimationStyle = DEFAULT_BET_STYLE;
  private chipRadius = CHIP_RADIUS;
  private potLayout: "mound" | "spread" = "mound";
  private sweepRemainingMs = 0;
  private flightSeed = 0;

  constructor(private readonly onChanged: () => void) {}

  setSpace(space: ChipSpace): void {
    this.space = space;
  }

  setChipRadius(radius: number): void {
    if (!Number.isFinite(radius) || radius <= 0 || radius === this.chipRadius) return;
    this.chipRadius = radius;
  }

  setBetStyle(style: BetAnimationStyle): void {
    this.betStyle = style;
  }

  setPotLayout(layout: "mound" | "spread"): void {
    this.potLayout = layout;
  }

  syncPile(pot: number, bigBlind: number, paying: boolean): void {
    if (paying !== this.paying) {
      this.paying = paying;
      this.onChanged();
    }
    if (paying) return;
    const units = chipBreakdown(pot, bigBlind, MAX_POT_CHIPS);
    const slots = this.potLayout === "spread"
      ? spreadSlots(units.length, this.chipRadius, MAX_POT_CHIPS)
      : pileSlots(units.length, this.chipRadius, MAX_POT_COLUMNS);
    const centre = this.space.pot();
    const wanted = new Set<string>();

    units.forEach((unit, index) => {
      const key = `${unit.denomination}:${unit.denominationIndex}`;
      wanted.add(key);
      const slot = slots[index];
      const rest: Vec3 = {
        x: centre.x + slot.offsetX,
        y: this.space.feltY,
        z: centre.z + slot.offsetZ,
      };

      const existing = this.pile.get(key);
      if (existing) {
        this.rehome(existing, rest, slot.index);
        return;
      }
      this.pile.set(key, this.arrive(key, unit.denomination, rest, slot, PILE_DROP_RADII, this.sweepRemainingMs));
      this.onChanged();
    });

    this.prune(this.pile, wanted);
  }

  potMoundHeightPx(pixelsPerUnit: number, squash: number, chipRadius: number): number {
    if (this.pile.size === 0) return 0;
    const metrics = chipMetrics(pixelsPerUnit, squash, chipRadius);
    if (this.potLayout === "spread") return metrics.wallPx + metrics.radiusPx * 2;
    let tallestIndex = 0;
    for (const entry of this.pile.values()) {
      if (entry.chip.stackIndex > tallestIndex) tallestIndex = entry.chip.stackIndex;
    }
    return (tallestIndex + 1) * metrics.pitchPx + metrics.radiusPx * 2;
  }

  syncBets(bets: Array<{ slot: number; amount: number }>, seatCount: number, bigBlind: number): void {
    const wanted = new Set<string>();
    for (const { slot, amount } of bets) {
      const units = chipBreakdown(amount, bigBlind, MAX_BET_CHIPS);
      if (units.length === 0) continue;
      const layout = betSlots(units.length, this.chipRadius);
      const origin = this.space.betSpot(slot, seatCount);
      const theta = seatAngle(slot, seatCount);
      const tangent = { x: -Math.sin(theta), z: Math.cos(theta) };

      units.forEach((unit, index) => {
        const key = `${slot}:${unit.denomination}:${unit.denominationIndex}`;
        wanted.add(key);
        const place = layout[index];
        const rest: Vec3 = {
          x: origin.x + tangent.x * place.offsetX,
          y: this.space.feltY,
          z: origin.z + tangent.z * place.offsetX,
        };
        const existing = this.bets.get(key);
        if (existing) {
          this.rehome(existing, rest, place.index);
          return;
        }
        this.bets.set(key, this.arrive(key, unit.denomination, rest, place, BET_DROP_RADII, 0, slot));
        this.onChanged();
      });
    }
    this.prune(this.bets, wanted);
  }

  sweepBets(): void {
    const profile = MOTION.sweep;
    const pot = this.space.pot();
    let order = 0;
    for (const entry of this.bets.values()) {
      const from = entry.chip.position;
      const spread = this.chipRadius * 1.9;
      const angle = order * GOLDEN_ANGLE_RAD;
      const to: Vec3 = {
        x: pot.x + Math.cos(angle) * spread,
        y: this.space.feltY,
        z: pot.z + Math.sin(angle) * spread * 0.6,
      };
      this.launch({
        denomination: entry.chip.denomination,
        from,
        to,
        fromStack: entry.chip.stackIndex,
        toStack: 0,
        profile,
        delayMs: order * profile.staggerMs,
      });
      order += 1;
    }
    if (order > 0) {
      this.sweepRemainingMs = sprayDurationMs(order, profile);
      this.onChanged();
    }
    this.bets.clear();
  }

  /** For moments a sweep would lie: a new hand over a stale one, or the payout itself. */
  clearBets(): void {
    if (this.bets.size > 0) this.onChanged();
    this.bets.clear();
  }

  spawnBet(
    slot: number,
    seatCount: number,
    amount: number,
    bigBlind: number,
    kind: ChipMoveKind = "bet",
  ): void {
    const base = MOTION[kind] ?? MOTION.bet;
    const style = betStyleMotion(this.betStyle);
    const profile: MotionProfile = {
      ...base,
      arcPeakRadii: base.arcPeakRadii * style.arcScale,
      staggerMs: base.staggerMs * style.staggerScale,
    };
    const origin = this.space.tray(slot, seatCount);
    const spot = this.space.betSpot(slot, seatCount);
    const denominations = spraySequence(amount, bigBlind, MAX_SPRAY_CHIPS);
    if (denominations.length === 0) return;
    const layout = betSlots(denominations.length, this.chipRadius);
    const theta = seatAngle(slot, seatCount);
    const tangent = { x: -Math.sin(theta), z: Math.cos(theta) };

    denominations.forEach((denomination, index) => {
      const place = layout[index];
      const scatter = style.scatterRadii > 0
        ? {
          x: Math.sin(index * GOLDEN_ANGLE_RAD) * style.scatterRadii * this.chipRadius,
          z: Math.cos(index * GOLDEN_ANGLE_RAD) * style.scatterRadii * this.chipRadius * 0.6,
        }
        : { x: 0, z: 0 };
      this.launch({
        denomination,
        ownerSlot: slot,
        from: { x: origin.x, y: this.space.feltY, z: origin.z },
        to: {
          x: spot.x + tangent.x * place.offsetX + scatter.x,
          y: this.space.feltY,
          z: spot.z + tangent.z * place.offsetX + scatter.z,
        },
        fromStack: index,
        toStack: style.scatterRadii > 0 ? 0 : place.index,
        profile,
        delayMs: index * profile.staggerMs,
        varianceScale: style.varianceScale,
      });
    });
    this.onChanged();
  }

  payOut(
    winners: Array<{ slot: number; amount: number }>,
    seatCount: number,
    bigBlind: number,
  ): void {
    if (winners.length === 0) return;

    for (const entry of [...this.pile.values(), ...this.bets.values()]) {
      if (!entry.carrier) continue;
      const index = this.flights.indexOf(entry.carrier);
      if (index >= 0) this.flights.splice(index, 1);
      entry.carrier = null;
      entry.visible = true;
    }

    const resting = [...this.pile.values(), ...this.bets.values()]
      .map((entry) => entry.chip)
      .sort((a, b) => b.stackIndex - a.stackIndex);
    this.pile.clear();
    this.bets.clear();

    const total = winners.reduce((sum, winner) => sum + Math.max(0, winner.amount), 0);
    let cursor = 0;

    winners.forEach((winner, index) => {
      const home = this.space.payout(winner.slot, seatCount);
      const last = index === winners.length - 1;
      const share = total > 0 ? Math.max(0, winner.amount) / total : 1 / winners.length;
      const wanted = last
        ? resting.length - cursor
        : Math.min(resting.length - cursor, Math.max(1, Math.round(resting.length * share)));
      const chips = resting.slice(cursor, cursor + Math.max(0, wanted));
      cursor += chips.length;

      const sources = chips.length > 0
        ? chips.map((chip) => ({ denomination: chip.denomination, from: { ...chip.position }, fromStack: chip.stackIndex }))
        : this.fallbackPayoutSources(winner.amount, bigBlind);
      if (sources.length === 0) return;

      const landing = pileSlots(
        Math.min(sources.length, MAX_POT_CHIPS),
        this.chipRadius,
        MAX_POT_COLUMNS,
      );
      if (landing.length === 0) return;
      const tierHeight = Math.max(...landing.map((slot) => slot.index)) + 1;
      const stagger = Math.min(
        MOTION.payout.staggerMs,
        PAYOUT_LAUNCH_WINDOW_MS / Math.max(1, sources.length),
      );

      sources.forEach((source, order) => {
        const base = landing[order % landing.length];
        const tier = Math.floor(order / landing.length);
        const slot = { ...base, index: base.index + tier * tierHeight };
        this.launch({
          denomination: source.denomination,
          from: source.from,
          to: { x: home.x + slot.offsetX, y: this.space.feltY, z: home.z + slot.offsetZ },
          fromStack: source.fromStack,
          toStack: slot.index,
          profile: MOTION.payout,
          delayMs: order * stagger,
          linger: { holdMs: PAYOUT_HOLD_MS, fadeMs: PAYOUT_FADE_MS, elapsedMs: 0 },
          visibleBeforeLaunch: true,
        });
      });
    });
    this.onChanged();
  }

  private fallbackPayoutSources(
    amount: number,
    bigBlind: number,
  ): Array<{ denomination: number; from: Vec3; fromStack: number }> {
    const pot = this.space.pot();
    const denominations = spraySequence(amount, bigBlind, MAX_PAYOUT_CHIPS);
    const slots = pileSlots(denominations.length, this.chipRadius, MAX_POT_COLUMNS);
    return denominations.map((denomination, index) => ({
      denomination,
      from: { x: pot.x + slots[index].offsetX, y: this.space.feltY, z: pot.z + slots[index].offsetZ },
      fromStack: slots[index].index,
    }));
  }

  clearFlights(): void {
    if (this.flights.length > 0) this.onChanged();
    this.flights.length = 0;
    this.sweepRemainingMs = 0;
    for (const entry of this.pile.values()) { entry.visible = true; entry.carrier = null; }
    for (const entry of this.bets.values()) { entry.visible = true; entry.carrier = null; }
  }

  update(deltaMs: number, reducedMotion: boolean): boolean {
    if (this.flights.length === 0) return false;
    const delta = Math.max(0, Number.isFinite(deltaMs) ? deltaMs : 0);
    this.sweepRemainingMs = Math.max(0, this.sweepRemainingMs - delta);

    for (let index = this.flights.length - 1; index >= 0; index -= 1) {
      const flight = this.flights[index];

      if (flight.landed) {
        const linger = flight.linger;
        if (!linger) {
          this.flights.splice(index, 1);
          continue;
        }
        linger.elapsedMs += delta;
        const fading = linger.elapsedMs - linger.holdMs;
        flight.chip.opacity = fading <= 0
          ? 1
          : linger.fadeMs > 0 ? Math.max(0, 1 - fading / linger.fadeMs) : 0;
        if (fading >= linger.fadeMs) this.flights.splice(index, 1);
        continue;
      }

      if (!reducedMotion && flight.delayMs > 0) {
        flight.delayMs -= delta;
        // A chip waiting its turn is still motion: the scheduler must not
        // sleep between a spray being requested and its last chip leaving.
        if (flight.delayMs > 0) continue;
      }

      flight.elapsedMs += delta;
      const t = reducedMotion || flight.profile.durationMs <= 0
        ? 1
        : Math.min(1, flight.elapsedMs / flight.profile.durationMs);

      if (t >= 1) {
        flight.chip.position = { ...flight.to };
        flight.chip.stackIndex = flight.toStack;
        flight.chip.airborne = false;
        flight.chip.lift = 0;
        flight.chip.driftXPx = 0;
        flight.chip.driftYPx = 0;
        flight.chip.rollRad = 0;
        flight.chip.scaleX = 1;
        flight.chip.scaleY = 1;
        flight.onArrive?.();
        if (flight.linger) {
          flight.landed = true;
          continue;
        }
        this.flights.splice(index, 1);
        continue;
      }

      const progress = springCurve(t, flight.profile.feel);
      const lift = arcLift(t);
      const squash = deformation(t);
      const drift = flightDrift(t, flight.variance);
      flight.chip.position = {
        x: flight.from.x + (flight.to.x - flight.from.x) * progress,
        y: flight.from.y + (flight.to.y - flight.from.y) * progress + lift * flight.arcPeak,
        z: flight.from.z + (flight.to.z - flight.from.z) * progress,
      };
      flight.chip.stackIndex = flight.fromStack + (flight.toStack - flight.fromStack) * progress;
      flight.chip.airborne = !hasLanded(t);
      flight.chip.lift = lift;
      flight.chip.driftXPx = drift.x;
      flight.chip.driftYPx = drift.y;
      flight.chip.rollRad = flightRoll(t, flight.variance);
      flight.chip.scaleX = squash.scaleX;
      flight.chip.scaleY = squash.scaleY;
    }
    return true;
  }

  isIdle(): boolean {
    return this.flights.length === 0;
  }

  drawList(): RenderChip[] {
    const out: RenderChip[] = [];
    for (const entry of this.pile.values()) if (entry.visible) out.push(entry.chip);
    for (const entry of this.bets.values()) if (entry.visible) out.push(entry.chip);
    for (const flight of this.flights) {
      if (flight.delayMs > 0 && !flight.visibleBeforeLaunch) continue;
      out.push(flight.chip);
    }
    return out;
  }

  drawListForOwner(ownerSlot: number): RenderChip[] {
    return this.drawList().filter((chip) => chip.ownerSlot === ownerSlot);
  }

  debugChipPositions(): Vec3[] {
    return this.flights.map((flight) => ({ ...flight.chip.position }));
  }

  debugFlightTargets(): Vec3[] {
    return this.flights.map((flight) => ({ ...flight.to }));
  }

  debugPileSize(): number {
    return this.pile.size;
  }

  debugBetChips(): number {
    return this.bets.size;
  }

  private rehome(entry: PermanentChip, rest: Vec3, stackIndex: number): void {
    entry.chip.position = rest;
    entry.chip.stackIndex = stackIndex;
    if (!entry.carrier) return;
    entry.carrier.to = { ...rest };
    entry.carrier.toStack = stackIndex;
    entry.carrier.from = { ...rest, y: rest.y + PILE_DROP_RADII * this.chipRadius };
  }

  private arrive(
    key: string,
    denomination: number,
    rest: Vec3,
    slot: StackSlot,
    dropRadii: number,
    delayMs: number,
    ownerSlot?: number,
  ): PermanentChip {
    const entry: PermanentChip = {
      visible: false,
      carrier: null,
      chip: {
        denomination,
        position: rest,
        stackIndex: slot.index,
        seed: seedOf(key),
        airborne: false,
        lift: 0,
        driftXPx: 0,
        driftYPx: 0,
        rollRad: 0,
        scaleX: 1,
        scaleY: 1,
        opacity: 1,
        ownerSlot,
      },
    };
    entry.carrier = this.launch({
      denomination,
      ownerSlot,
      from: { ...rest, y: rest.y + dropRadii * this.chipRadius },
      to: rest,
      fromStack: slot.index,
      toStack: slot.index,
      profile: MOTION.drop,
      delayMs: delayMs + slot.index * MOTION.drop.staggerMs,
      onArrive: () => {
        entry.visible = true;
        entry.carrier = null;
      },
    });
    return entry;
  }

  private launch(spec: {
    denomination: number;
    ownerSlot?: number;
    from: Vec3;
    to: Vec3;
    fromStack: number;
    toStack: number;
    profile: MotionProfile;
    delayMs: number;
    varianceScale?: number;
    onArrive?: () => void;
    linger?: { holdMs: number; fadeMs: number; elapsedMs: number };
    visibleBeforeLaunch?: boolean;
  }): Flight {
    this.flightSeed += 1;
    const seed = this.flightSeed;
    const raw = flightVariance(seed);
    const scale = spec.varianceScale ?? 1;
    const flight: Flight = {
      chip: {
        denomination: spec.denomination,
        position: { ...spec.from },
        stackIndex: spec.fromStack,
        seed,
        airborne: true,
        lift: 0,
        driftXPx: 0,
        driftYPx: 0,
        rollRad: 0,
        scaleX: 1,
        scaleY: 1,
        opacity: 1,
        ownerSlot: spec.ownerSlot,
      },
      from: { ...spec.from },
      to: { ...spec.to },
      fromStack: spec.fromStack,
      toStack: spec.toStack,
      profile: spec.profile,
      arcPeak: spec.profile.arcPeakRadii * this.chipRadius,
      variance: {
        rollRad: raw.rollRad * scale,
        driftXPx: raw.driftXPx * scale,
        driftYPx: raw.driftYPx * scale,
        driftPhase: raw.driftPhase,
      },
      elapsedMs: 0,
      delayMs: Math.max(0, spec.delayMs),
      onArrive: spec.onArrive,
      landed: false,
      linger: spec.linger,
      visibleBeforeLaunch: spec.visibleBeforeLaunch ?? false,
    };
    this.flights.push(flight);
    return flight;
  }

  private prune(population: Map<string, PermanentChip>, wanted: Set<string>): void {
    for (const key of population.keys()) {
      if (wanted.has(key)) continue;
      population.delete(key);
      this.onChanged();
    }
  }
}

function seedOf(key: string): number {
  let hash = 2166136261;
  for (let index = 0; index < key.length; index += 1) {
    hash ^= key.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0) % 100000;
}
