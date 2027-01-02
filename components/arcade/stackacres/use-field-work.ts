"use client";

/** Working the ground: digging and removing beds, sowing one or a row, and what a tool does on the square in front of the farmer. Lifted out of the farm screen as it was. */

import { herdKey, herdSquares } from "@/lib/stackacres/herd";
import { dogSquares, type GuardDog } from "@/lib/stackacres/guard-dog";
import { type Dispatch, type SetStateAction, useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { breakSound, collectSound, feedSound, hoeSound, liftSound, muckSound, placeSound, sowRowSound, sowSound, sprinklerSound, swingSound, tendSound } from "@/lib/audio/stackacres-sfx";
import { isLivestock, type StackAcresCrop, type StackAcresStock } from "@/lib/stackacres/catalogue";
import { ACTION_BATCH_WINDOW_MS, actionForUnits, type BatchableAction } from "@/lib/stackacres/action-batch";
import { type StackAcresUnitSnapshot } from "@/lib/stackacres/units";
import { beltAnimation, type BeltContext, type BeltTarget, type BeltTool, resolveBeltAction } from "@/lib/stackacres/toolbelt";
import { hasSoilTile, soilSlotForTile } from "@/lib/stackacres/soil";
import { acreGateAtSoilTile, locksClicks, type Replay, soilSquareFenceKey } from "./farm-screen-shared";
import { type Sprinkler, sprinklerKey } from "@/lib/stackacres/sprinklers";
import { cropWaitReason, liveTools, NO_PLAN, resolveSmartAction, walksWithoutDigging } from "@/lib/stackacres/smart-action";
import { canRowLength, type Facing, hoeRowLength, tilesAhead, workableRun } from "@/lib/stackacres/hoes";
import { greenhouseCovers, type GreenhouseSite } from "@/lib/stackacres/greenhouse-site";
import { overgrownSoilTile } from "@/lib/stackacres/crop-field-obstacles";
import type { LandObstacleSnapshot } from "@/lib/stackacres/land-clearing";
import type { PathKind } from "@/lib/stackacres/cobblestone";
import { type PlacementPreview, type StackAcresWorldApi, type TapPoint, type UseSquare } from "./world-contract";
import { SWING_STRIKE_MS } from "@/lib/stackacres-td/swing";
import { HOE_STRIKE_MS } from "@/lib/stackacres-td/hoe";
import { type Action, unitsBeingCollected } from "@/lib/stackacres/farm-actions";
import { comboLabel, type ComboState, nextCombo } from "@/lib/stackacres/combo";
import { stockZone } from "@/lib/stackacres/world";
import { PEN_ZONE_IDS, type ZoneId } from "@/lib/stackacres/zones";
import { soilToMapTile } from "@/lib/stackacres/hoeable";
import type { FarmActionResult } from "./farm-action-result";
import { type AheadPlan, planReader, type SquareAhead } from "./square-ahead";
import { type FarmProcessing } from "./farm-response";
import type { AcreDeed } from "@/components/arcade/stackacres/acre-deed";
import type { RefObject } from "react";
import type { SoilMap } from "@/lib/stackacres/soil";

const PATH_SOUND: Readonly<Record<PathKind, "wood" | "stone" | "dirt">> = {
  cobble: "stone", flagstone: "stone", herringbone: "stone", planks: "wood", decking: "wood", dirt: "dirt", clay: "dirt", sand: "dirt",
};

interface UseFieldWorkInput {
  act: (body: Action, options?: { after?: Promise<unknown>; replay?: Replay; }) => Promise<FarmActionResult>;
  pendingSoilPlacementsRef: RefObject<Map<string, Promise<FarmActionResult>>>;
  ask: (body: Action, options?: { after?: Promise<unknown>; }) => void;
  flushSowRef: RefObject<() => void>;
  soilMapForTiles: SoilMap;
  armedLift: { tx: number; ty: number; } | null;
  fencedSquares: Set<string>;
  sprinklerAt: Map<string, Sprinkler>;
  pathAt: Set<string>;
  pathKind: PathKind;
  built: ReadonlySet<string>;
  greenhouse: GreenhouseSite | null;
  landObstacles: readonly LandObstacleSnapshot[];
  ownedAcres: Set<string>;
  water: number;
  feed: number;
  processing: FarmProcessing;
  gold: number;
  nowMs: number;
  seed: "lettuce" | "spinach" | "radish" | "onion" | "carrot" | "potato" | "cabbage" | "broccoli" | "pepper" | "bell_pepper" | "celery" | "green_bean" | "tomato" | "corn" | "eggplant" | "wheat" | null;
  seedStock: Partial<Record<"lettuce" | "spinach" | "radish" | "onion" | "carrot" | "potato" | "cabbage" | "broccoli" | "pepper" | "bell_pepper" | "celery" | "green_bean" | "tomato" | "corn" | "eggplant" | "wheat", number>>;
  sprinklerKind: "stone" | "wooden";
  hoeLifts: boolean;
  barnToday: string;
  squareAhead: SquareAhead;
  liveUnits: StackAcresUnitSnapshot[];
  guardDogs: readonly GuardDog[];
  pinned: BeltTool;
  manual: boolean;
  nearWater: boolean;
  equipment: import("@/lib/stackacres/hoes").StackAcresEquipment[];
  worldRef: RefObject<StackAcresWorldApi | null>;
  setArmedLift: Dispatch<SetStateAction<{ tx: number; ty: number; } | null>>;
  tapAnchorRef: RefObject<TapPoint | null>;
  acreDeed: AcreDeed;
  tapBatched: (kind: BatchableAction, unitId: string) => void;
  inFlightRef: RefObject<Set<string>>;
  triggerCascade: (originUnitId: string, originStock: StackAcresStock) => Promise<void>;
  lastHarvestsRef: RefObject<Map<string, { crit: boolean; units: StackAcresUnitSnapshot[]; }>>;
  setError: Dispatch<SetStateAction<string | null>>;
  feedPen: (zone: ZoneId) => void;
  onTendAnimal: (unitId: string) => void;
  onSowTile: (tx: number, ty: number, stock: StackAcresCrop) => void;
}

export function useFieldWork({
  act,
  pendingSoilPlacementsRef,
  ask,
  flushSowRef,
  soilMapForTiles,
  armedLift,
  fencedSquares,
  sprinklerAt,
  pathAt,
  pathKind,
  built,
  greenhouse,
  landObstacles,
  ownedAcres,
  water,
  feed,
  processing,
  gold,
  nowMs,
  seed,
  seedStock,
  sprinklerKind,
  hoeLifts,
  barnToday,
  squareAhead,
  liveUnits,
  guardDogs,
  pinned,
  manual,
  nearWater,
  equipment,
  worldRef,
  setArmedLift,
  tapAnchorRef,
  acreDeed,
  tapBatched,
  inFlightRef,
  triggerCascade,
  lastHarvestsRef,
  setError,
  feedPen,
  onTendAnimal,
  onSowTile,
}: UseFieldWorkInput) {
  const pickComboRef = useRef<ComboState | null>(null);
  const onPlaceSoilTile = useCallback(
    (tx: number, ty: number) => {
      const key = `${tx},${ty}`;
      const request = act({ action: "place-soil-tile", tx, ty });
      // Held only until this request settles, so sowing can wait for the bed.
      pendingSoilPlacementsRef.current.set(key, request);
      void request.finally(() => {
        if (pendingSoilPlacementsRef.current.get(key) === request) {
          pendingSoilPlacementsRef.current.delete(key);
        }
      });
    },
    [act, pendingSoilPlacementsRef],
  );

  const onRemoveSoilTile = useCallback(
    (tx: number, ty: number) => {
      muckSound();
      ask({ action: "remove-soil-tile", tx, ty });
    },
    [ask],
  );

  const sowRun = useRef<{ stock: StackAcresCrop; tiles: { tx: number; ty: number }[] } | null>(null);
  const sowTimer = useRef<number | null>(null);

  const flushSowRun = useCallback(() => {
    const run = sowRun.current;
    sowRun.current = null;
    if (sowTimer.current !== null) {
      window.clearTimeout(sowTimer.current);
      sowTimer.current = null;
    }
    if (!run || run.tiles.length === 0) return;
    const waiting = run.tiles
      .map((tile) => pendingSoilPlacementsRef.current.get(`${tile.tx},${tile.ty}`))
      .filter((pending) => pending !== undefined);
    void act(
      run.tiles.length === 1
        ? { action: "stock", stock: run.stock, tx: run.tiles[0].tx, ty: run.tiles[0].ty }
        : { action: "stock", stock: run.stock, tiles: run.tiles },
      { after: waiting.length > 0 ? Promise.allSettled(waiting) : undefined },
    );
  }, [act, pendingSoilPlacementsRef]);

  useEffect(() => { flushSowRef.current = flushSowRun; }, [flushSowRef, flushSowRun]);

  const queueSow = useCallback(
    (stock: StackAcresCrop, tx: number, ty: number) => {
      if (sowRun.current && sowRun.current.stock !== stock) flushSowRun();
      const tiles = sowRun.current?.tiles ?? [];
      const already = tiles.some((tile) => tile.tx === tx && tile.ty === ty);
      sowRun.current = { stock, tiles: already ? tiles : [...tiles, { tx, ty }] };
      if (sowTimer.current === null) {
        sowTimer.current = window.setTimeout(() => {
          sowTimer.current = null;
          flushSowRun();
        }, ACTION_BATCH_WINDOW_MS);
      }
    },
    [flushSowRun],
  );

  const onPlaceSoilRow = useCallback(
    (tiles: { tx: number; ty: number }[]) => {
      const request = act({ action: "place-soil-tile", tx: tiles[0].tx, ty: tiles[0].ty, tiles });
      for (const tile of tiles) {
        const key = `${tile.tx},${tile.ty}`;
        pendingSoilPlacementsRef.current.set(key, request);
        void request.finally(() => {
          if (pendingSoilPlacementsRef.current.get(key) === request) pendingSoilPlacementsRef.current.delete(key);
        });
      }
    },
    [act, pendingSoilPlacementsRef],
  );

  const onSowRow = useCallback(
    (stock: StackAcresCrop, tiles: { tx: number; ty: number }[]) => {
      flushSowRun();
      const waiting = tiles
        .map((tile) => pendingSoilPlacementsRef.current.get(`${tile.tx},${tile.ty}`))
        .filter((pending) => pending !== undefined);
      ask({ action: "stock", stock, tiles }, { after: waiting.length > 0 ? Promise.allSettled(waiting) : undefined });
    },
    [ask, flushSowRun, pendingSoilPlacementsRef],
  );

  const clearedIds = useMemo(
    () => new Set(landObstacles.filter((obstacle) => obstacle.cleared).map((obstacle) => obstacle.id)),
    [landObstacles],
  );

  const beltView = useCallback(() => {
    const standing = new Set([...herdSquares(liveUnits), ...dogSquares(guardDogs)]);
    const isOccupied = ({ mx, my }: { mx: number; my: number }) => standing.has(herdKey(mx, my));
    const isBuilt = ({ mx, my }: { mx: number; my: number }) => built.has(`${mx},${my}`) || greenhouseCovers(greenhouse, mx, my);
    const targetFor = (tile: { tx: number; ty: number } | null, on: StackAcresUnitSnapshot | null): BeltTarget => ({
      unit: on,
      tile,
      bedded: tile ? hasSoilTile(soilMapForTiles, tile.tx, tile.ty) : false,
      armed: Boolean(tile && armedLift && armedLift.tx === tile.tx && armedLift.ty === tile.ty),
      fenced: tile ? fencedSquares.has(soilSquareFenceKey(tile)) : false,
      sprinkler: tile ? sprinklerAt.get(sprinklerKey(tile.tx, tile.ty)) ?? null : null,
      pathed: tile ? pathAt.has(soilSquareFenceKey(tile)) : false,
      built: tile ? isBuilt(soilToMapTile(tile.tx, tile.ty)) : false,
      occupied: tile ? isOccupied(soilToMapTile(tile.tx, tile.ty)) : false,
      overgrown: tile ? overgrownSoilTile(tile.tx, tile.ty, clearedIds) : false,
      gate: tile ? acreGateAtSoilTile(tile, ownedAcres) : undefined,
    });
    const beltContext: BeltContext = {
      water,
      feed,
      shelfFeed: processing.inventory,
      gold,
      nowMs,
      seed,
      seedsHeld: seed ? seedStock[seed] ?? 0 : 0,
      wood: processing.inventory.wood ?? 0,
      stone: processing.inventory.stone ?? 0,
      sprinklerKind,
      pathKind,
      hoeLifts,
      careDay: barnToday,
    };
    return { targetFor, beltContext };
  }, [armedLift, fencedSquares, sprinklerAt, pathAt, pathKind, built, greenhouse, clearedIds, ownedAcres, soilMapForTiles, water, feed, processing.inventory, gold, nowMs, seed, seedStock, sprinklerKind, hoeLifts, barnToday, liveUnits, guardDogs]);

  // A new reader whenever the farm changes, so the plan is never for a farm that has moved on; between changes the
  // screen renders again only for a square that alters the plan (square-ahead.ts).
  const readPlan = useMemo(() => {
    let view: ReturnType<typeof beltView> | null = null;
    return planReader(squareAhead, (front): AheadPlan => {
      if (!front) return { smart: NO_PLAN, live: new Set<BeltTool>() };
      const { targetFor, beltContext } = (view ??= beltView());
      const on = front.square.unitId ? liveUnits.find((candidate) => candidate.id === front.square.unitId) ?? null : null;
      const soil = targetFor(front.square.tile, on);
      return {
        smart: resolveSmartAction({ world: front.world, soil, ctx: beltContext, pinned, manual, nearWater }),
        live: liveTools(soil, beltContext, nearWater),
      };
    });
  }, [squareAhead, beltView, liveUnits, pinned, manual, nearWater]);
  const { smart, live } = useSyncExternalStore(squareAhead.subscribe, readPlan, readPlan);
  const belt: BeltTool = smart.tool ?? pinned;

  const placement = useMemo<PlacementPreview | null>(() => {
    if (pinned !== "path") return null;
    const { targetFor, beltContext } = beltView();
    return {
      kind: pathKind,
      judge: (tile) => {
        const { kind } = resolveBeltAction("path", targetFor(tile, null), beltContext);
        return kind === "path" ? "place" : kind === "arm-unpath" || kind === "unpath" ? "pickup" : "no";
      },
    };
  }, [pinned, pathKind, beltView]);

  const rowRunFor = useCallback(
    (tile: { tx: number; ty: number } | null, facing: Facing | undefined, tool: BeltTool = belt) => {
      if ((tool !== "hoe" && tool !== "seeds" && tool !== "can") || !tile || !facing) return null;
      const reach = tool === "can" ? canRowLength(equipment) : hoeRowLength(equipment);
      if (reach < 2) return null;
      const { targetFor, beltContext } = beltView();
      const want = tool === "hoe" ? "till" : tool === "can" ? "water" : "plant";
      let left = tool === "can" ? beltContext.water : beltContext.seedsHeld;
      const works = (next: { tx: number; ty: number }): boolean => {
        if (want !== "till" && left < 1) return false;
        const slot = soilSlotForTile(soilMapForTiles, next.tx, next.ty);
        const on = slot === null ? null : liveUnits.find((candidate) => candidate.soilSlot === slot) ?? null;
        if (resolveBeltAction(tool, targetFor(next, on), beltContext).kind !== want) return false;
        left -= 1;
        return true;
      };
      const ahead = tilesAhead(tile, facing, reach);
      const run = want === "water" ? ahead.filter(works) : workableRun(ahead, works);
      return { want, run } as const;
    },
    [equipment, belt, beltView, soilMapForTiles, liveUnits],
  );

  const [workPreview, setWorkPreview] = useState<readonly { tx: number; ty: number }[]>([]);
  const onUseCharge = useCallback(
    (square: UseSquare | null) => {
      const found = square ? rowRunFor(square.tile, square.facing) : null;
      setWorkPreview(found && found.run.length > 0 ? found.run : []);
    },
    [rowRunFor],
  );

  const onUseSquare = useCallback(
    (square: UseSquare) => {
      const unit = square.unitId ? liveUnits.find((candidate) => candidate.id === square.unitId) ?? null : null;
      const { targetFor, beltContext } = beltView();
      const soil = targetFor(square.tile, unit);
      const plan = resolveSmartAction({ world: square.world ?? null, soil, ctx: beltContext, pinned, manual, nearWater });
      if (plan.world) {
        if (!square.stroke) worldRef.current?.useFront();
        return;
      }
      const animal = unit !== null && isLivestock(unit.stock);
      const tool = !animal && square.picked && locksClicks(pinned) ? pinned : plan.tool ?? pinned;
      const action = resolveBeltAction(tool, soil, beltContext);
      if (walksWithoutDigging(action, square, pinned)) return;
      const found = square.row ? rowRunFor(square.tile, square.facing, tool) : null;
      if (found && found.run.length > (found.want === "water" ? 0 : 1)) {
        const { want, run } = found;
        if (armedLift) setArmedLift(null);
        tapAnchorRef.current = square.at;
        if (want === "water") {
          const ids = run.flatMap((next) => {
            const slot = soilSlotForTile(soilMapForTiles, next.tx, next.ty);
            const on = slot === null ? null : liveUnits.find((candidate) => candidate.soilSlot === slot) ?? null;
            return on ? [on.id] : [];
          });
          const body = actionForUnits("water", ids);
          if (body) {
            worldRef.current?.rowImpact(run, "water");
            void act(body);
          }
          return;
        }
        worldRef.current?.farmerAction(want === "till" ? "hoe" : "plant", square.at);
        worldRef.current?.rowImpact(run, want === "till" ? "hoe" : "plant");
        if (want === "till") {
          swingSound();
          window.setTimeout(hoeSound, HOE_STRIKE_MS);
          onPlaceSoilRow(run);
        } else if (seed) {
          window.setTimeout(sowRowSound, SWING_STRIKE_MS);
          onSowRow(seed, run);
        }
        return;
      }
      if (action.kind !== "arm-lift" && action.kind !== "lift" && action.kind !== "arm-unfence" && action.kind !== "unfence" && action.kind !== "arm-unsprinkler" && action.kind !== "unsprinkler" && action.kind !== "arm-unpath" && action.kind !== "unpath" && armedLift) {
        setArmedLift(null);
      }
      if (action.kind === "idle" || action.kind === "nothing") {
        const says = (manual && pinned !== "hand" && !!square.tile) || animal || (tool === "path" && !unit && soil.tile !== null);
        const reason = square.stroke ? null : says && action.kind === "nothing" ? action.reason : cropWaitReason(soil, beltContext);
        if (reason) worldRef.current?.floatAt(square.at, reason, "deny");
        return;
      }
      if (action.kind === "arm-lift" || action.kind === "arm-unfence" || action.kind === "arm-unsprinkler" || action.kind === "arm-unpath") {
        if (square.stroke) return;
        setArmedLift({ tx: action.tx, ty: action.ty });
        worldRef.current?.floatAt(square.at, action.reason, "deny");
        return;
      }
      if (action.kind === "deed") {
        if (square.stroke) return;
        acreDeed.open(action.acreId);
        return;
      }
      const animation = beltAnimation(action);
      if (animation) worldRef.current?.farmerAction(animation, square.at);
      tapAnchorRef.current = square.at;
      const voice = !square.stroke || sowRun.current === null;
      switch (action.kind) {
        case "water":
          tapBatched("water", action.unitId);
          return;
        case "collect": {
          if (unitsBeingCollected(inFlightRef.current).has(action.unitId)) return;
          const picked = liveUnits.find((candidate) => candidate.id === action.unitId);
          const combo = nextCombo(pickComboRef.current, Date.now());
          pickComboRef.current = combo;
          if (picked) collectSound(picked.stock, combo.count);
          const comboText = comboLabel(combo.count);
          if (comboText) worldRef.current?.floatAt(square.at, comboText, "gain");
          worldRef.current?.pullCrop(action.unitId);
          // Not batched: the cascade chains off this request's own result.
          void act({ action: "collect", unitIds: [action.unitId] }).then((result) => {
            if (result.ok && picked) void triggerCascade(action.unitId, picked.stock);
            else lastHarvestsRef.current.delete(action.unitId);
          });
          return;
        }
        case "replant": {
          const picked = liveUnits.find((candidate) => candidate.id === action.unitId);
          if (picked) collectSound(picked.stock);
          worldRef.current?.pullCrop(action.unitId);
          void act({ action: "replant", unitId: action.unitId }).then((result) => {
            if (!result.ok) setError(result.message ?? "That crop could not be replanted.");
          });
          return;
        }
        case "feed": {
          const zone = unit ? stockZone(unit.stock) : null;
          if (zone && PEN_ZONE_IDS.includes(zone)) {
            feedPen(zone);
            return;
          }
          if (unit) feedSound(unit.stock);
          worldRef.current?.animalReact(action.unitId, null);
          ask({ action: "feed", unitId: action.unitId });
          return;
        }
        case "tend":
          if (unit) tendSound(unit.stock);
          onTendAnimal(action.unitId);
          return;
        case "clear":
          muckSound();
          ask({ action: "clear", unitId: action.unitId });
          return;
        case "till":
          if (voice) {
            swingSound();
            window.setTimeout(hoeSound, HOE_STRIKE_MS);
          }
          onPlaceSoilTile(action.tx, action.ty);
          return;
        case "lift":
          setArmedLift(null);
          onRemoveSoilTile(action.tx, action.ty);
          return;
        case "plant":
          if (voice) window.setTimeout(sowSound, SWING_STRIKE_MS);
          if (square.stroke) {
            queueSow(action.stock, action.tx, action.ty);
            return;
          }
          onSowTile(action.tx, action.ty, action.stock);
          return;
        case "fence": {
          if (voice) placeSound("wood");
          const { mx, my } = soilToMapTile(action.tx, action.ty);
          ask({ action: "place-fence", tx: mx, ty: my });
          return;
        }
        case "unfence": {
          breakSound();
          setArmedLift(null);
          const { mx, my } = soilToMapTile(action.tx, action.ty);
          ask({ action: "remove-fence", tx: mx, ty: my });
          return;
        }
        case "sprinkler":
          if (voice) sprinklerSound();
          ask({ action: "place-sprinkler", tx: action.tx, ty: action.ty, kind: action.sprinklerKind });
          return;
        case "unsprinkler":
          liftSound();
          setArmedLift(null);
          ask({ action: "remove-sprinkler", tx: action.tx, ty: action.ty });
          return;
        case "path": {
          if (voice) placeSound(PATH_SOUND[action.pathKind]);
          const { mx, my } = soilToMapTile(action.tx, action.ty);
          ask({ action: "place-path", tx: mx, ty: my, kind: action.pathKind });
          return;
        }
        case "unpath": {
          muckSound();
          setArmedLift(null);
          const { mx, my } = soilToMapTile(action.tx, action.ty);
          ask({ action: "remove-path", tx: mx, ty: my });
          return;
        }
      }
    },
    [liveUnits, beltView, pinned, manual, nearWater, rowRunFor, armedLift, worldRef, tapAnchorRef, setArmedLift, seed, soilMapForTiles, act, onPlaceSoilRow, onSowRow, acreDeed, tapBatched, onTendAnimal, ask, onPlaceSoilTile, onRemoveSoilTile, onSowTile, inFlightRef, pickComboRef, triggerCascade, lastHarvestsRef, setError, feedPen, queueSow],
  );

  return { onUseCharge, smart, belt, workPreview, placement, onUseSquare, live };
}
