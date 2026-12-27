"use client";

import { useCallback, useEffect, useImperativeHandle, useLayoutEffect, useRef, useState, type RefObject } from "react";
import type { Point } from "@/lib/stackacres-td/movement";
// Type-only, so neither Phaser nor the gauge scene lands in this file's
// bundle: both are loaded at runtime by the effect below.
import type * as PhaserNS from "phaser";
import type { HuntScopeScene } from "./hunt-scope-scene";
import type { StackAcresWorldProps } from "../stackacres/world-contract";
import { StackAcresJoystick } from "./joystick";
import { StackAcresDesktopControls } from "./desktop-controls";
import { StackAcresUseKey } from "./use-key";
import { useInputMode } from "./use-input-mode";
import { cityResolution } from "./city-view";
import type { TopdownScene } from "./scene";

const MIN_TILES_ACROSS = 20;
const MIN_TILES_DOWN = 13;

function canvasDpr(): number {
  return Math.max(1, Math.min(3, window.devicePixelRatio || 1));
}

export function pickZoom(hostWidth: number, hostHeight: number, dpr: number): number {
  const across = Math.floor((hostWidth * dpr) / (MIN_TILES_ACROSS * 16));
  const down = Math.floor((hostHeight * dpr) / (MIN_TILES_DOWN * 16));
  return Math.max(1, Math.min(across, down));
}

type ScenePush = {
  [K in keyof TopdownScene]: K extends `set${string}` ? K : never;
}[keyof TopdownScene];

/** Hands a prop to the scene whenever it changes. The boot effect hands over the first values. */
function useScenePush<K extends ScenePush>(sceneRef: RefObject<TopdownScene | null>, method: K, value: Parameters<TopdownScene[K]>[0]): void {
  useLayoutEffect(() => {
    const scene = sceneRef.current;
    if (scene) (scene[method] as (next: typeof value) => void).call(scene, value);
  }, [sceneRef, method, value]);
}

export function StackAcresTopdownWorld(props: StackAcresWorldProps) {
  const {
    getSaveKey,
    units,
    celebrate,
    soilTiles,
    woodNodes,
    stoneNodes,
    forageNodes,
    landObstacles,
    fences,
    sprinklers,
    paths,
    hoeChargeable,
    workPreview,
    sprinklerPreview,
    guardDogs,
    ownsCat = false,
    empireBuildings,
    buildMode,
    buildGhost,
    grocery,
    groceryGhost,
    restaurant,
    restaurantGhost,
    rodHeld,
    smartLit,
    marketForSale,
    rayLetter,
    shelvesBare,
    millRunning,
    rainy,
    rainyDays,
    revival,
    handHired,
    greenhouse,
    greenhouseGhost,
    api,
  } = props;
  const hostRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<TopdownScene | null>(null);
  const gameRef = useRef<PhaserNS.Game | null>(null);
  const scopeRef = useRef<HuntScopeScene | null>(null);
  /** The world has the farmer (a cast), so the stick and the Use key stand down. A stalk does not set this: the Use
   *  key takes its shot. */
  const [castLocked, setCastLocked] = useState(false);
  const [hunting, setHunting] = useState(false);

  // A layout effect: a Phaser frame can land between a commit and a passive effect, and a tap in it would reach stale
  // handlers.
  const propsRef = useRef(props);
  useLayoutEffect(() => {
    propsRef.current = props;
  });

  useEffect(() => {
    const saveKey = getSaveKey();
    if (!saveKey) throw new Error("The farm opened without a save.");
    let cancelled = false;
    let observer: ResizeObserver | null = null;
    let game: { destroy: (removeCanvas: boolean) => void } | null = null;
    const host = hostRef.current;
    if (!host) return;

    void (async () => {
      const [Phaser, { TopdownScene: SceneClass }] = await Promise.all([import("phaser"), import("./scene")]);
      if (cancelled) return;
      const p = () => propsRef.current;
      const touch = navigator.maxTouchPoints > 0 || window.matchMedia("(pointer: coarse)").matches;
      let cityZoomLimit: number | null = null;
      const scene = new SceneClass(
        {
          onCityScale: (maxZoom) => {
            cityZoomLimit = maxZoom;
            return resize();
          },
          onReady: () => {
            if (process.env.NODE_ENV !== "production" && game) {
              (window as unknown as { __stackacres?: unknown }).__stackacres = { scene: sceneRef.current, game };
            }
            p().onReady();
          },
          onUseSquare: (square) => p().onUseSquare(square),
          onCancel: () => {
            scopeRef.current?.giveUp();
            sceneRef.current?.cancel();
            p().onCancel();
          },
          onUseCharge: (square) => p().onUseCharge(square),
          onGroundTap: (zone, at, world) => p().onGroundTap(zone, at, world),
          onBarnTap: () => p().onBarnTap(),
          onSeedSellerTap: () => p().onSeedSellerTap(),
          onTownBuyerTap: (buyer) => p().onTownBuyerTap(buyer),
          onMarketOwnerTap: () => p().onMarketOwnerTap(),
          onTownTalk: (talk) => p().onTownTalk(talk),
          onTownChoices: (open) => p().onTownChoices(open),
          onGiftTo: (npc) => p().onGiftTo(npc),
          talkSituation: (npc) => p().talkSituation(npc),
          onHomeTap: (home) => p().onHomeTap?.(home),
          onRevivalTap: (institution) => p().onRevivalTap(institution),
          onGymTap: (station, at) => p().onGymTap(station, at),
          onSupplyBusTap: (area) => p().onSupplyBusTap(area),
          onSignpostTap: () => p().onSignpostTap(),
          onRayLetterTap: () => p().onRayLetterTap(),
          onWorkshopTap: () => p().onWorkshopTap(),
          onWellTap: (at) => p().onWellTap(at),
          onDockTap: (at, castPower) => p().onDockTap(at, castPower),
          onThicketTap: (at) => p().onThicketTap(at),
          onTreeTap: (nodeId, at) => p().onTreeTap(nodeId, at),
          maySwing: (at) => p().maySwing(at),
          onStoneTap: (nodeId, at) => p().onStoneTap(nodeId, at),
          onForageTap: (nodeId, at) => p().onForageTap(nodeId, at),
          onLandTap: (obstacleId, at) => p().onLandTap(obstacleId, at),
          onGreenhouseTap: () => p().onGreenhouseTap(),
          onRayTap: (at) => p().onRayTap(at),
          onHouseTap: (at) => p().onHouseTap(at),
          onBedTap: (at) => p().onBedTap(at),
          onMirrorTap: () => p().onMirrorTap(),
          onTravelerTap: (traveler, at) => p().onTravelerTap(traveler, at),
          onSecretZoneTap: (zoneId, at) => p().onSecretZoneTap(zoneId, at),
          onQuestPlaceTap: (placeId, at) => p().onQuestPlaceTap(placeId, at),
          onViewMoved: () => p().onViewMoved(),
          onPlaceEntered: (name) => {
            scopeRef.current?.giveUp();
            p().onPlaceEntered(name);
          },
          onInputLocked: setCastLocked,
          onNearWater: (near) => p().onNearWater(near),
          onFront: (probe) => p().onFront(probe),
          onBuildTap: (tile) => p().onBuildTap(tile),
          onJobBoardTap: () => p().onJobBoardTap(),
          onStoreDeskTap: () => p().onStoreDeskTap(),
          onStaffTap: (name, at) => p().onStaffTap(name, at),
          onRestaurantTap: (what) => p().onRestaurantTap(what),
          onLoungeDoorTap: () => p().onLoungeDoorTap(),
          onLoungeCardTableTap: () => p().onLoungeCardTableTap(),
        },
        host,
        { saveKey, touch },
      );
      const size = () => {
        const native = canvasDpr();
        const full = pickZoom(host.clientWidth, host.clientHeight, native);
        const { dpr, zoom } = cityZoomLimit === null ? { dpr: native, zoom: full } : cityResolution(native, full, cityZoomLimit);
        return {
          width: Math.max(16, Math.floor(host.clientWidth * dpr)),
          height: Math.max(16, Math.floor(host.clientHeight * dpr)),
          zoom,
        };
      };
      const first = size();
      const instance = new Phaser.Game({
        type: Phaser.AUTO,
        parent: host,
        pixelArt: true,
        // The scene snaps to device pixels itself; Phaser's rounding floors in art pixels.
        roundPixels: false,
        backgroundColor: "#140c1c",
        input: { mouse: false, touch: false, keyboard: false },
        scale: { mode: Phaser.Scale.NONE, width: first.width, height: first.height },
        audio: { noAudio: true },
        scene,
      });
      game = instance;
      gameRef.current = instance;
      sceneRef.current = scene;
      scene.setHostSize(host.clientWidth, host.clientHeight);
      scene.setZoom(first.zoom);
      const now = propsRef.current;
      scene.setUnits(now.units);
      scene.setSoil(now.soilTiles);
      scene.setWoodNodes(now.woodNodes);
      scene.setStoneNodes(now.stoneNodes);
      scene.setForageNodes(now.forageNodes);
      scene.setLandObstacles(now.landObstacles);
      scene.setFences(now.fences);
      scene.setSprinklers(now.sprinklers);
      scene.setPaths(now.paths);
      scene.setChargeable(now.hoeChargeable);
      scene.setSprinklerPreview(now.sprinklerPreview);
      scene.setPets(now.guardDogs, now.ownsCat ?? false);
      scene.setEmpireBuildings(now.empireBuildings);
      scene.setBuildMode(now.buildMode);
      scene.setBuildGhost(now.buildGhost);
      scene.setGrocery(now.grocery);
      scene.setGroceryGhost(now.groceryGhost);
      scene.setRestaurant(now.restaurant);
      scene.setRestaurantGhost(now.restaurantGhost);
      scene.setRodHeld(now.rodHeld);
      scene.setSmartHighlight(now.smartLit);
      scene.setMarketForSale(now.marketForSale);
      scene.setRayLetter(now.rayLetter);
      scene.setShelvesBare(now.shelvesBare);
      scene.setMillRunning(now.millRunning);
      scene.setRainy(now.rainy);
      scene.setRainyDays(now.rainyDays);
      scene.setRevival(now.revival);
      scene.setHandHired(now.handHired);
      scene.setGreenhouse(now.greenhouse);
      scene.setGreenhouseGhost(now.greenhouseGhost);
      scene.setClockSource(() => p().clockHour());
      scene.setDaySource(() => p().clockDay());
      scene.setFarmClock(() => p().farmNow());

      const resize = () => {
        const next = size();
        if (instance.scale.width !== next.width || instance.scale.height !== next.height) instance.scale.resize(next.width, next.height);
        return next.zoom;
      };
      const fit = () => {
        if (!instance.isBooted) return;
        scene.setHostSize(host.clientWidth, host.clientHeight);
        scene.setZoom(resize());
      };
      instance.events.once("ready", fit);
      observer = new ResizeObserver(fit);
      observer.observe(host);
    })();

    return () => {
      cancelled = true;
      observer?.disconnect();
      sceneRef.current = null;
      scopeRef.current = null;
      gameRef.current = null;
      game?.destroy(true);
      if (process.env.NODE_ENV !== "production") {
        delete (window as unknown as { __stackacres?: unknown }).__stackacres;
      }
    };
  }, [getSaveKey]);

  useImperativeHandle(
    api,
    () => ({
      popUnit: (unitId) => sceneRef.current?.popUnit(unitId),
      pullCrop: (unitId) => sceneRef.current?.pullCrop(unitId),
      celebrateCascade: (unitIds) => sceneRef.current?.celebrate(unitIds),
      celebrateCrit: (unitId, multiplier) => sceneRef.current?.celebrateCrit(unitId, multiplier),
      handChores: (jobs) => sceneRef.current?.handChores(jobs),
      startTalk: (name) => sceneRef.current?.startTalk(name) ?? false,
      floatAt: (at, text, tone) => sceneRef.current?.floatAt(at, text, tone),
      setTravelerUnlocks: (unlocked) => sceneRef.current?.setTravelerUnlocks(unlocked),
      mapPin: () => sceneRef.current?.mapPin() ?? null,
      enterKitchen: (state) => sceneRef.current?.enterKitchen(state),
      farmerTile: () => sceneRef.current?.farmerTile() ?? null,
      enterLounge: async () => {
        const scene = sceneRef.current;
        if (!scene) throw new Error("The world isn't ready.");
        await scene.enterLounge();
      },
      farmerAction: (action, impact) => sceneRef.current?.farmerAction(action, impact),
      rowImpact: (tiles, kind) => sceneRef.current?.rowImpact(tiles, kind),
      useFront: () => sceneRef.current?.useFront(),
      setFarmerSheet: (image) => sceneRef.current?.setFarmerSheet(image),
      emote: (who, kind) => sceneRef.current?.emote(who, kind),
      gymSession: (station) => sceneRef.current?.gymSession(station),
      swingHit: (tag, left, total, item) => sceneRef.current?.swingHit(tag, left, total, item),
      sleep: async (whileDark) => {
        const scene = sceneRef.current;
        if (scene) await scene.sleep(whileDark);
        else await whileDark();
      },
      endFishingCast: (outcome) => sceneRef.current?.endFishingCast(outcome),
      revealCatch: (fish) => sceneRef.current?.revealCatch(fish),
      startFishingGauge: (request) => {
        const game = gameRef.current;
        const host = hostRef.current;
        // No map: hand the close straight back, so the shell does not think a cast is still running.
        if (!game || !host) {
          request.onClosed?.();
          return;
        }
        void (async () => {
          const { launchFishingGauge } = await import("../stackacres/fishing-gauge-scene");
          if (gameRef.current !== game) {
            request.onClosed?.();
            return;
          }
          launchFishingGauge(
            game,
            {
              species: request.species,
              title: request.title,
              landedHint: request.landedHint,
              fishingLevel: request.fishingLevel,
              host,
              dpr: host.clientWidth ? game.canvas.width / host.clientWidth : canvasDpr(),
            },
            {
              onLanded: () => request.onLanded?.(),
              onEscaped: () => request.onEscaped?.(),
              onClosed: () => request.onClosed?.(),
            },
          );
        })();
      },
      endHunt: () => scopeRef.current?.giveUp(),
      startHuntScope: (request) => {
        const game = gameRef.current;
        const host = hostRef.current;
        // No map: hand the close straight back, so the shell does not think a stalk is still running.
        if (!game || !host) {
          request.onClosed?.();
          return;
        }
        void (async () => {
          const { launchHuntScope } = await import("./hunt-scope-scene");
          if (gameRef.current !== game) {
            request.onClosed?.();
            return;
          }
          setHunting(true);
          scopeRef.current = launchHuntScope(
            game,
            {
              species: request.species,
              weapon: request.weapon,
              level: request.level,
              assist: request.assist,
              seed: request.seed,
              dpr: canvasDpr(),
              getPlayerWorld: () => sceneRef.current?.farmerPoint() ?? { x: 0, y: 0 },
              walk: (from, random, player) => sceneRef.current?.quarryWalk(from, random, player) ?? from,
              worldToScreen: (point) => sceneRef.current?.screenPoint(point) ?? { x: 0, y: 0 },
            },
            {
              onShot: (report) => request.onShot?.(report),
              onLost: () => request.onLost?.(),
              onClosed: () => {
                scopeRef.current = null;
                setHunting(false);
                request.onClosed?.();
              },
            },
          );
        })();
      },
    }),
    [],
  );

  useInputMode();
  const cancel = useCallback(() => {
    scopeRef.current?.giveUp();
    sceneRef.current?.cancel();
    propsRef.current.onCancel();
  }, []);
  const onToolKey = useCallback((slot: number) => propsRef.current.onToolKey(slot), []);
  const onStick = useCallback((push: Point | null) => sceneRef.current?.setStick(push), []);
  // Phaser's input is disabled, so catch a press on the quarry before the map turns it into a walk.
  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    let held: number | null = null;
    const down = (event: PointerEvent) => {
      if (!scopeRef.current || held !== null || event.button !== 0) return;
      const rect = host.getBoundingClientRect();
      if (!scopeRef.current.pressAt(event.clientX - rect.left, event.clientY - rect.top)) return;
      held = event.pointerId;
      host.setPointerCapture(held);
      event.stopImmediatePropagation();
    };
    const up = (event: PointerEvent) => {
      if (held !== event.pointerId) return;
      held = null;
      event.stopImmediatePropagation();
      if (event.type === "pointercancel") scopeRef.current?.giveUp();
      else scopeRef.current?.useUp();
    };
    host.addEventListener("pointerdown", down, true);
    host.addEventListener("pointerup", up, true);
    host.addEventListener("pointercancel", up, true);
    return () => {
      host.removeEventListener("pointerdown", down, true);
      host.removeEventListener("pointerup", up, true);
      host.removeEventListener("pointercancel", up, true);
    };
  }, []);
  const onUseHeld = useCallback((down: boolean) => {
    const scope = scopeRef.current;
    if (scope) {
      if (down) scope.useDown();
      else scope.useUp();
      return;
    }
    sceneRef.current?.setUseHeld(down);
  }, []);

  useScenePush(sceneRef, "setUnits", units);
  useScenePush(sceneRef, "setSoil", soilTiles);
  useScenePush(sceneRef, "setWoodNodes", woodNodes);
  useScenePush(sceneRef, "setStoneNodes", stoneNodes);
  useScenePush(sceneRef, "setBuildMode", buildMode);
  useScenePush(sceneRef, "setRodHeld", rodHeld);
  useScenePush(sceneRef, "setRestaurant", restaurant);
  useScenePush(sceneRef, "setRestaurantGhost", restaurantGhost);
  useLayoutEffect(() => {
    if (celebrate) sceneRef.current?.celebrate([celebrate.unitId]);
  }, [celebrate]);
  useScenePush(sceneRef, "setForageNodes", forageNodes);
  useScenePush(sceneRef, "setLandObstacles", landObstacles);
  useScenePush(sceneRef, "setFences", fences);
  useScenePush(sceneRef, "setSprinklers", sprinklers);
  useScenePush(sceneRef, "setPaths", paths);
  useScenePush(sceneRef, "setChargeable", hoeChargeable);
  useScenePush(sceneRef, "setWorkPreview", workPreview);
  useScenePush(sceneRef, "setSprinklerPreview", sprinklerPreview);
  useLayoutEffect(() => {
    sceneRef.current?.setPets(guardDogs, ownsCat);
  }, [guardDogs, ownsCat]);
  useScenePush(sceneRef, "setEmpireBuildings", empireBuildings);
  useScenePush(sceneRef, "setSmartHighlight", smartLit);
  useScenePush(sceneRef, "setMarketForSale", marketForSale);
  useScenePush(sceneRef, "setRayLetter", rayLetter);
  useScenePush(sceneRef, "setShelvesBare", shelvesBare);
  useScenePush(sceneRef, "setMillRunning", millRunning);
  useScenePush(sceneRef, "setRainy", rainy);
  useScenePush(sceneRef, "setRevival", revival);
  const rainyKey = rainyDays.join(",");
  useLayoutEffect(() => {
    sceneRef.current?.setRainyDays(rainyKey ? rainyKey.split(",").map(Number) : []);
  }, [rainyKey]);
  useScenePush(sceneRef, "setHandHired", handHired);
  const greenhouseTx = greenhouse?.tx;
  const greenhouseTy = greenhouse?.ty;
  useLayoutEffect(() => {
    sceneRef.current?.setGreenhouse(greenhouseTx === undefined || greenhouseTy === undefined ? null : { tx: greenhouseTx, ty: greenhouseTy });
  }, [greenhouseTx, greenhouseTy]);
  useScenePush(sceneRef, "setGreenhouseGhost", greenhouseGhost);
  useScenePush(sceneRef, "setBuildGhost", buildGhost);
  useScenePush(sceneRef, "setGrocery", grocery);
  useScenePush(sceneRef, "setGroceryGhost", groceryGhost);

  return (
    <>
      <div ref={hostRef} className="sa-world sa-world-topdown" aria-hidden="true" />
      <StackAcresJoystick onStick={onStick} hidden={castLocked} />
      <StackAcresDesktopControls onStick={onStick} onUseHeld={onUseHeld} onToolKey={onToolKey} onCancel={cancel} hidden={castLocked} />
      <StackAcresUseKey
        onHeld={onUseHeld}
        label={props.useKeyLabel}
        word={props.useKeyWord}
        icon={props.useKeyIcon}
        idle={props.useKeyIdle && !hunting}
        hidden={castLocked}
      />
    </>
  );
}
