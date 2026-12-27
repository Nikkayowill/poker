"use client";

import { useEffect, useRef } from "react";
import type { RefObject } from "react";
import type { PublicSeat } from "@/lib/game/types";
import type { BetAnimationStyle } from "@/lib/scene/bet-style";
import type { BetFlight } from "@/lib/scene/chips/bet-flight";
import { ChipScene } from "@/lib/scene/chips/chip-scene";
import { solveChipWorldRadius, CHIP_MATERIALS, type ChipMaterial } from "@/lib/scene/chips/chip-spec";
import { chipDesignMaterial } from "@/lib/cosmetics/catalog";
import { METRES_PER_WORLD_UNIT, racetrackChipSpace, type ChipSpace } from "@/lib/scene/chip-space";
import { CHIP_RADIUS, MAX_PIXEL_RATIO } from "@/lib/scene/scene-config";
import { perspectiveProjection, scaledProjection, type SceneProjection } from "@/lib/scene/scene-projection";
import {
  BOARD_CARD_WIDTH_M,
  DEALER_HEAD_Y,
  FELT_TOP_Y,
  MOBILE_LANDSCAPE_MAX_WIDTH_PX,
  SEAT_COUNT,
  SEAT_SETBACK,
  TABLE_OUTER,
  communityCardsAnchor,
  dealerAnchor,
  dealerHead,
  dealerShoulderRoom,
  feltOutline,
  fitCamera,
  potAnchor,
  seatAnchor,
  seatHead,
  seatShoulderRoom,
  seatTrayAnchor,
  type Camera,
} from "@/lib/scene/table-anchors";
import type { StackchipsSceneSeam } from "@/lib/scene/seam-contract";
import {
  afterFrame,
  clampDelta,
  isAwake,
  markDirty,
  SLEEPING,
  type SchedulerState,
} from "@/lib/scene/render-scheduler";
import { paintChip } from "./chip-painter";
import { paintRoom } from "./paint-room";

const HUD_FRACTION = 0.08;

const SEAT_RING_HALF_WIDTH = TABLE_OUTER.halfWidth + SEAT_SETBACK;

export interface RacetrackLayout {
  width: number;
  height: number;
  seats: Array<{
    slot: number;
    x: number;
    y: number;
    hands: { x: number; y: number };
    shoulderPx: number;
    near: number;
    toward: { x: number; y: number };
    bet: { x: number; y: number };
  }>;
  board: {
    x: number;
    y: number;
    cardWidthPx: number;
  };
  pot: {
    x: number;
    y: number;
    moundHeightPx: number;
  };
  dealer: { x: number; y: number; shoulderPx: number };
}

export interface RacetrackSceneProps {
  seats: PublicSeat[];
  slots?: number[];
  pot: number;
  bigBlind: number;
  streetBets: Array<{ slot: number; amount: number }>;
  street: string;
  paying: boolean;
  winners: Array<{ slot: number; amount: number }>;
  handNumber: number;
  betFlights: BetFlight[];
  betStyle: BetAnimationStyle;
  onReady?: (ready: boolean) => void;
  /** Mount point inside the DOM table, above the board but below hole cards. */
  foregroundHostRef?: RefObject<HTMLDivElement | null>;
  onLayout?: (layout: RacetrackLayout) => void;
}

const identitySlots = (count: number): number[] => Array.from({ length: count }, (_, i) => i);

export function RacetrackScene({
  seats,
  slots,
  pot,
  bigBlind,
  streetBets,
  street,
  paying,
  winners,
  handNumber,
  betFlights,
  betStyle,
  onReady,
  foregroundHostRef,
  onLayout,
}: RacetrackSceneProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  // Held in refs so the mount effect stays mount-only: a parent passing an
  // inline callback would otherwise rebuild the canvas on every render.
  const onReadyRef = useRef(onReady);
  const onLayoutRef = useRef(onLayout);
  useEffect(() => { onReadyRef.current = onReady; }, [onReady]);
  useEffect(() => { onLayoutRef.current = onLayout; }, [onLayout]);

  const pumpRef = useRef<(() => void) | null>(null);
  const publishLayoutRef = useRef<(() => void) | null>(null);
  const engineRef = useRef<{
    canvas: HTMLCanvasElement;
    ctx: CanvasRenderingContext2D;
    foregroundCanvas: HTMLCanvasElement | null;
    foregroundCtx: CanvasRenderingContext2D | null;
    chips: ChipScene;
    chipRadius: number;
    space: ChipSpace;
    scheduler: SchedulerState;
    camera: Camera;
    room: SceneProjection;
    chipView: SceneProjection;
    size: { width: number; height: number };
    lastFrameMs: number;
    frames: number;
    reducedMotion: boolean;
    seatCount: number;
    slots: number[];
    seatChipMaterials: Array<Partial<Record<number, ChipMaterial>>>;
    handledFlights: Set<string>;
    paidOutHand: number | null;
    lastPayoutSlots: number[];
    disposed: boolean;
  } | null>(null);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      onReadyRef.current?.(false);
      return;
    }
    host.appendChild(canvas);
    const foregroundCanvas = document.createElement("canvas");
    const foregroundCtx = foregroundCanvas.getContext("2d");
    const foregroundHost = foregroundHostRef?.current;
    if (foregroundHost && foregroundCtx) {
      foregroundHost.appendChild(foregroundCanvas);
    }

    const markChanged = () => {
      const engine = engineRef.current;
      if (!engine || engine.disposed) return;
      engine.scheduler = markDirty(engine.scheduler, performance.now());
    };

    const space = racetrackChipSpace();
    const chips = new ChipScene(markChanged);
    chips.setSpace(space);

    const startCamera = fitCamera({ width: 1, height: 1, hudFraction: HUD_FRACTION });
    engineRef.current = {
      canvas,
      ctx,
      foregroundCanvas: foregroundHost && foregroundCtx ? foregroundCanvas : null,
      foregroundCtx: foregroundHost && foregroundCtx ? foregroundCtx : null,
      chips,
      space,
      scheduler: markDirty(SLEEPING, performance.now()),
      camera: startCamera,
      room: perspectiveProjection(startCamera),
      chipView: scaledProjection(perspectiveProjection(startCamera), METRES_PER_WORLD_UNIT),
      chipRadius: CHIP_RADIUS,
      size: { width: 0, height: 0 },
      lastFrameMs: performance.now(),
      frames: 0,
      reducedMotion: window.matchMedia("(prefers-reduced-motion: reduce)").matches,
      seatCount: SEAT_COUNT,
      slots: slots ?? identitySlots(seats.length),
      seatChipMaterials: Array.from({ length: SEAT_COUNT }, () => ({})),
      handledFlights: new Set(),
      paidOutHand: null,
      lastPayoutSlots: [],
      disposed: false,
    };

    const fit = () => {
      const engine = engineRef.current;
      if (!engine || engine.disposed) return;
      const hostBox = host.getBoundingClientRect();
      if (hostBox.width < 1 || hostBox.height < 1) return;
      const ratio = Math.min(window.devicePixelRatio || 1, MAX_PIXEL_RATIO);
      engine.canvas.width = Math.round(hostBox.width * ratio);
      engine.canvas.height = Math.round(hostBox.height * ratio);
      if (engine.foregroundCanvas) {
        engine.foregroundCanvas.width = Math.round(hostBox.width * ratio);
        engine.foregroundCanvas.height = Math.round(hostBox.height * ratio);
      }
      engine.size = { width: hostBox.width, height: hostBox.height };

      engine.camera = fitCamera({
        width: hostBox.width,
        height: hostBox.height,
        hudFraction: HUD_FRACTION,
      });
      engine.room = perspectiveProjection(engine.camera);
      engine.chipView = scaledProjection(engine.room, METRES_PER_WORLD_UNIT);
      engine.chipRadius = solveChipWorldRadius(
        CHIP_RADIUS,
        engine.chipView.scaleAt(engine.space.pot()),
      );
      engine.chips.setChipRadius(engine.chipRadius);
      engine.chips.setPotLayout(hostBox.width <= MOBILE_LANDSCAPE_MAX_WIDTH_PX ? "spread" : "mound");
      publishLayout();
      markChanged();
      pumpRef.current?.();
    };

    const publishLayout = () => {
      const engine = engineRef.current;
      if (!engine || engine.disposed) return;
      const count = engine.seatCount;
      const seatLayout: RacetrackLayout["seats"] = [];
      for (const slot of engine.slots) {
        const head = seatHead(slot, count);
        const crown = engine.room.project(head);
        const floor = seatAnchor(slot, count);
        const room = seatShoulderRoom(slot, count);
        const left = engine.room.project({ x: floor.x - room / 2, y: head.y, z: floor.z });
        const right = engine.room.project({ x: floor.x + room / 2, y: head.y, z: floor.z });
        const hands = engine.room.project(seatTrayAnchor(slot, count));
        const bet = engine.chipView.project(engine.space.betSpot(slot, count));
        seatLayout.push({
          slot,
          x: crown.x,
          y: crown.y,
          hands: { x: hands.x, y: hands.y },
          shoulderPx: Math.abs(right.x - left.x),
          near: (floor.z / SEAT_RING_HALF_WIDTH + 1) / 2,
          toward: { x: 0, y: -1 },
          bet: { x: bet.x, y: bet.y },
        });
      }
      const dealerFloor = dealerAnchor();
      const dealerCrown = engine.room.project(dealerHead());
      const dealerRoom = dealerShoulderRoom(count);
      const dealerLeft = engine.room.project({ x: dealerFloor.x - dealerRoom / 2, y: DEALER_HEAD_Y, z: dealerFloor.z });
      const dealerRight = engine.room.project({ x: dealerFloor.x + dealerRoom / 2, y: DEALER_HEAD_Y, z: dealerFloor.z });

      const boardAnchor = communityCardsAnchor();
      const board = engine.room.project(boardAnchor);
      const boardCardWidthPx = BOARD_CARD_WIDTH_M * engine.room.scaleAt(boardAnchor);
      const potSpot = engine.room.project(potAnchor());
      const moundHeightPx = engine.chips.potMoundHeightPx(
        engine.chipView.scaleAt(engine.space.pot()),
        engine.chipView.groundSquash,
        engine.chipRadius,
      );
      for (const seat of seatLayout) {
        const inwardX = potSpot.x - seat.x;
        const inwardY = potSpot.y - seat.y;
        const dominant = Math.max(Math.abs(inwardX), Math.abs(inwardY)) || 1;
        seat.toward = { x: inwardX / dominant, y: inwardY / dominant };
      }
      onLayoutRef.current?.({
        width: engine.size.width,
        height: engine.size.height,
        seats: seatLayout,
        board: { x: board.x, y: board.y, cardWidthPx: boardCardWidthPx },
        pot: { x: potSpot.x, y: potSpot.y, moundHeightPx },
        dealer: {
          x: dealerCrown.x,
          y: dealerCrown.y,
          shoulderPx: Math.abs(dealerRight.x - dealerLeft.x),
        },
      });
    };

    publishLayoutRef.current = publishLayout;
    fit();

    const observer = new ResizeObserver(fit);
    observer.observe(host);
    window.addEventListener("orientationchange", fit);

    const motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    const onMotionChange = () => {
      const engine = engineRef.current;
      if (engine) engine.reducedMotion = motionQuery.matches;
    };
    motionQuery.addEventListener("change", onMotionChange);

    let frameHandle = 0;
    const tick = () => {
      const engine = engineRef.current;
      if (!engine || engine.disposed) return;

      const now = performance.now();
      const delta = clampDelta(now - engine.lastFrameMs);
      engine.lastFrameMs = now;

      const moved = engine.chips.update(delta, engine.reducedMotion);

      const ratio = Math.min(window.devicePixelRatio || 1, MAX_PIXEL_RATIO);
      engine.ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      paintRoom(engine.ctx, engine.camera, engine.size);
      const drawList = engine.chips.drawList()
        .sort((a, b) => a.position.z - b.position.z || a.stackIndex - b.stackIndex);
      const materialFor = (chip: (typeof drawList)[number]) =>
        chip.ownerSlot !== undefined ? engine.seatChipMaterials[chip.ownerSlot]?.[chip.denomination] : undefined;
      for (const chip of drawList) {
        paintChip(engine.ctx, engine.chipView, chip, engine.chipRadius, materialFor(chip));
      }
      if (engine.foregroundCtx && engine.foregroundCanvas) {
        engine.foregroundCtx.setTransform(ratio, 0, 0, ratio, 0, 0);
        engine.foregroundCtx.clearRect(0, 0, engine.size.width, engine.size.height);
        const localBetChips = engine.chips.drawListForOwner(0);
        for (const chip of localBetChips) {
          paintChip(engine.foregroundCtx, engine.chipView, chip, engine.chipRadius, materialFor(chip));
        }
      }
      engine.frames += 1;

      engine.scheduler = engine.chips.isIdle()
        ? SLEEPING
        : afterFrame(engine.scheduler, now, moved);
      frameHandle = isAwake(engine.scheduler) ? requestAnimationFrame(tick) : 0;
    };

    const pump = () => {
      const engine = engineRef.current;
      if (!engine || engine.disposed) return;
      if (frameHandle === 0) {
        engine.lastFrameMs = performance.now();
        frameHandle = requestAnimationFrame(tick);
      }
    };
    pumpRef.current = pump;
    pump();
    onReadyRef.current?.(true);

    {
      const toViewport = (point: { x: number; y: number }) => {
        const rect = canvas.getBoundingClientRect();
        return { x: rect.left + point.x, y: rect.top + point.y };
      };
      const seam: StackchipsSceneSeam = {
        chips: () => {
          const engine = engineRef.current;
          if (!engine) return [];
          return engine.chips.debugChipPositions()
            .map((position) => toViewport(engine.chipView.project(position)));
        },
        pileSize: () => engineRef.current?.chips.debugPileSize() ?? 0,
        seat: (slot: number) => {
          const engine = engineRef.current;
          if (!engine) return { x: 0, y: 0 };
          return toViewport(engine.room.project(seatHead(slot, engine.seatCount)));
        },
        betSpot: (slot: number) => {
          const engine = engineRef.current;
          if (!engine) return { x: 0, y: 0 };
          return toViewport(engine.chipView.project(engine.space.betSpot(slot, engine.seatCount)));
        },
        roomScale: () => {
          const engine = engineRef.current;
          if (!engine) return 0;
          return engine.chipView.scaleAt({ x: 0, y: engine.space.feltY, z: 0 });
        },
        roomFelt: () => {
          const engine = engineRef.current;
          if (!engine) return { width: 0, height: 0 };
          return feltScreenSize(engine.room);
        },
        roomLift: () => engineRef.current?.room.project({ x: 0, y: 0, z: 0 }).y ?? 0,
        lastFunnel: () => engineRef.current?.lastPayoutSlots ?? [],
        awake: () => isAwake(engineRef.current?.scheduler ?? SLEEPING),
        framesRendered: () => engineRef.current?.frames ?? 0,
      };
      window.__stackchipsScene = seam;
    }

    return () => {
      const engine = engineRef.current;
      onReadyRef.current?.(false);
      observer.disconnect();
      window.removeEventListener("orientationchange", fit);
      motionQuery.removeEventListener("change", onMotionChange);
      if (frameHandle) cancelAnimationFrame(frameHandle);
      publishLayoutRef.current = null;
      delete window.__stackchipsScene;
      if (engine) engine.disposed = true;
      canvas.remove();
      foregroundCanvas.remove();
      engineRef.current = null;
      pumpRef.current = null;
    };
    // Mount-only. Every prop below is applied through its own effect against
    // the live engine rather than by tearing the canvas down.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;
    const next = slots ?? identitySlots(seats.length);
    if (next.length === engine.slots.length && next.every((slot, i) => slot === engine.slots[i])) return;
    engine.slots = next;
    publishLayoutRef.current?.();
    pumpRef.current?.();
  }, [seats, slots]);

  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;
    const slotList = slots ?? identitySlots(seats.length);
    const next: Array<Partial<Record<number, ChipMaterial>>> = Array.from(
      { length: engine.seatCount },
      () => ({}),
    );
    seats.forEach((seat, i) => {
      const anchorSlot = slotList[i];
      if (anchorSlot === undefined) return;
      const overrides: Partial<Record<number, ChipMaterial>> = {};
      for (const denomination of Object.keys(CHIP_MATERIALS).map(Number)) {
        const material = chipDesignMaterial(seat.chipDesigns?.[denomination]);
        if (material) overrides[denomination] = material;
      }
      next[anchorSlot] = overrides;
    });
    engine.seatChipMaterials = next;
    pumpRef.current?.();
  }, [seats, slots]);

  useEffect(() => {
    engineRef.current?.chips.setBetStyle(betStyle);
  }, [betStyle]);

  const streetRef = useRef<{ handNumber: number; street: string } | null>(null);
  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;
    const previous = streetRef.current;
    streetRef.current = { handNumber, street };
    if (!previous) return;
    if (previous.handNumber !== handNumber) {
      engine.handledFlights.clear();
      engine.chips.clearFlights();
      engine.chips.clearBets();
      pumpRef.current?.();
    } else if (previous.street !== street) {
      engine.chips.sweepBets();
      pumpRef.current?.();
    }
  }, [street, handNumber]);

  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;
    const standing = streetBets.reduce((sum, bet) => sum + bet.amount, 0);
    engine.chips.syncPile(Math.max(0, pot - standing), bigBlind, paying);
    if (!paying) engine.chips.syncBets(streetBets, engine.seatCount, bigBlind);
    publishLayoutRef.current?.();
    pumpRef.current?.();
  }, [pot, bigBlind, paying, streetBets]);

  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;
    for (const flight of betFlights) {
      if (engine.handledFlights.has(flight.id)) continue;
      engine.handledFlights.add(flight.id);
      engine.chips.spawnBet(flight.slot, engine.seatCount, flight.amount, bigBlind, flight.kind);
    }
    pumpRef.current?.();
  }, [betFlights, bigBlind]);

  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;
    if (!paying || winners.length === 0) return;
    if (engine.paidOutHand === handNumber) return;
    engine.paidOutHand = handNumber;
    engine.lastPayoutSlots = winners.map((winner) => winner.slot);
    engine.chips.clearFlights();
    engine.chips.payOut(winners, engine.seatCount, bigBlind);
    pumpRef.current?.();
  }, [paying, winners, handNumber, bigBlind]);

  return <div className="table-scene table-scene-racetrack" ref={hostRef} aria-hidden="true" />;
}

function feltScreenSize(room: SceneProjection): { width: number; height: number } {
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const point of feltOutline()) {
    const screen = room.project({ x: point.x, y: FELT_TOP_Y, z: point.z });
    minX = Math.min(minX, screen.x);
    maxX = Math.max(maxX, screen.x);
    minY = Math.min(minY, screen.y);
    maxY = Math.max(maxY, screen.y);
  }
  return { width: maxX - minX, height: maxY - minY };
}
