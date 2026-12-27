"use client";

import { useCallback, useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { StackAcresUnitSnapshot } from "@/lib/stackacres/units";
import type { Point } from "@/lib/stackacres-td/movement";
// Type-only, so neither Phaser nor the gauge scene lands in this file's
// bundle: both are loaded at runtime by the effect below.
import type * as PhaserNS from "phaser";
import type { FishingGaugeScene } from "../stackacres/fishing-gauge-scene";
import type { HuntScopeScene } from "./hunt-scope-scene";
import type { StackAcresSceneUnit } from "../stackacres/world-contract";
import type { StackAcresWorldProps } from "../stackacres/world-contract";
import { StackAcresJoystick } from "./joystick";
import { StackAcresDesktopControls } from "./desktop-controls";
import { StackAcresUseKey } from "./use-key";
import { useInputMode } from "./use-input-mode";
import { cityResolution } from "./city-view";
import type { TopdownScene } from "./scene";

/**
 * The StackAcres map: the farm shell (stackacres-farm.tsx) renders it and talks
 * to it through ../stackacres/world-contract.ts.
 *
 * The ground is worked with the belt: a tool is held, the farmer walks to a
 * square, and `onUseSquare` hands it to the shell on arrival. The Use key beside
 * the thumb stick does the same for the square under his feet, and held down it
 * strokes a whole row.
 *
 * What it does not draw yet, and so ignores from the contract: the scythe
 * (`tool`, `cutter`), the farmhand, irrigation pipes, wildlife and fences,
 * drones, and moving a bed group by hold-and-drag. Those api methods are
 * no-ops below, each named, so the gap is visible rather than silent. None of
 * them has a belt slot either: a key that silently does nothing is what the
 * belt exists to stop, so the scythe and the pipe stay off it until this file
 * draws them. Every area IS drawn now (scene.ts's own list).
 *
 * Pixel art at a whole-number zoom: the canvas is the host at full device
 * resolution (lower in town on touch screens), and the camera zooms by the largest whole number that still
 * shows 20 tiles across and 13 down. Rendering at device resolution rather
 * than one canvas pixel per art pixel is what lets the farmer and the camera
 * glide a device pixel at a time; at art resolution every step was a 4px jump
 * and the farmer shook against the ground (see scene.ts's `placeCamera`).
 */

export const MIN_TILES_ACROSS = 20;
export const MIN_TILES_DOWN = 13;

/** Device pixels per CSS pixel, capped so a 3x screen does not bake a canvas
 *  nobody can afford. Read in one place so every layer drawn on this canvas
 *  (the map, and the fishing gauge over it) scales by the same number. */
function canvasDpr(): number {
  return Math.max(1, Math.min(3, window.devicePixelRatio || 1));
}

/** Device pixels per art pixel: the largest whole number that still shows 16 tiles across and 10 down. */
export function pickZoom(hostWidth: number, hostHeight: number, dpr: number): number {
  const across = Math.floor((hostWidth * dpr) / (MIN_TILES_ACROSS * 16));
  const down = Math.floor((hostHeight * dpr) / (MIN_TILES_DOWN * 16));
  return Math.max(1, Math.min(across, down));
}

function toSceneUnits(units: StackAcresUnitSnapshot[]): StackAcresSceneUnit[] {
  return units.map((unit) => ({
    id: unit.id,
    stock: unit.stock,
    state: unit.state,
    progress: unit.progress,
    permanent: unit.permanent,
    soilSlot: unit.soilSlot,
    housedIn: unit.housedIn,
    mapTx: unit.mapTx,
    mapTy: unit.mapTy,
    away: unit.away,
    seed: unit.seed,
  }));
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
  /** The live game, held so a layer can be added over the map after boot --
   *  currently just the fishing gauge (see `startFishingGauge`). */
  const gameRef = useRef<PhaserNS.Game | null>(null);
  /** The gauge scene while a fishing fight is up, else null. */
  const gaugeRef = useRef<FishingGaugeScene | null>(null);
  /** The scope scene while a stalk is up, else null. */
  const scopeRef = useRef<HuntScopeScene | null>(null);
  /** The world has the farmer (a cast), so the stick and the Use key stand
   *  down -- the scene refuses both anyway, and two lit controls that do
   *  nothing read as the game having frozen. React state rather than a ref
   *  because this one has to repaint.
   *
   *  A STALK does not set this: the scope is driven with the Use key (it is
   *  what takes the shot, see `startHuntScope`), so hiding the controls there
   *  would take away the button the player needs. */
  const [castLocked, setCastLocked] = useState(false);
  /** A stalk is up: the Use key takes the shot, so it stays lit however little there is to do on the square. */
  const [hunting, setHunting] = useState(false);

  // The scene calls back into whatever the shell currently is, not whatever it was at boot.
  // A layout effect, like the pushes below: a Phaser frame can land between a
  // commit and a passive effect, and a tap in it would reach the previous
  // render's handlers with the previous render's crops.
  const propsRef = useRef(props);
  useLayoutEffect(() => {
    propsRef.current = props;
  });

  const sceneUnits = useMemo(() => toSceneUnits(units), [units]);
  const latest = useRef({
    sceneUnits,
    soilTiles,
    woodNodes,
    stoneNodes,
    forageNodes,
    landObstacles,
    fences,
    sprinklers,
    paths,
    guardDogs,
    ownsCat,
    empireBuildings,
    buildMode,
    buildGhost,
    grocery,
    groceryGhost,
    restaurant,
    restaurantGhost,
  });
  useLayoutEffect(() => {
    latest.current = {
      sceneUnits,
      soilTiles,
      woodNodes,
      stoneNodes,
      forageNodes,
      landObstacles,
      fences,
      sprinklers,
      paths,
      guardDogs,
      ownsCat,
      empireBuildings,
      buildMode,
      buildGhost,
      grocery,
      groceryGhost,
      restaurant,
      restaurantGhost,
    };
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
            // e2e specs drive the scene through this, and ChronoDevPanel steps `game`'s clocks.
            // Set on ready, so its presence means the map is up.
            if (process.env.NODE_ENV !== "production" && game) {
              (window as unknown as { __stackacres?: unknown }).__stackacres = { scene: sceneRef.current, game };
            }
            p().onReady();
          },
          onUseSquare: (square) => p().onUseSquare(square),
          // The same three things as `cancel` below, which the keyboard's Escape calls.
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
          onDockTap: (at, cast) => p().onDockTap(at, cast),
          onCastOut: (cast) => {
            p().onCastOut(cast);
            void import("../stackacres/fishing-gauge-scene")
              .then(({ warmFishingArt }) => sceneRef.current && warmFishingArt(sceneRef.current))
              .catch(() => {});
          },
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
        // Fixed at boot, not read through `p()`: the scene keeps it for its
        // lifetime. It is in this effect's deps, so the one case where it did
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
        // The scene reads pointer events off the host itself.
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
      const now = latest.current;
      scene.setUnits(now.sceneUnits);
      scene.setSoil(now.soilTiles);
      scene.setWoodNodes(now.woodNodes);
      scene.setStoneNodes(now.stoneNodes);
      scene.setForageNodes(now.forageNodes);
      scene.setLandObstacles(now.landObstacles);
      scene.setFences(now.fences);
      scene.setSprinklers(now.sprinklers);
      scene.setPaths(now.paths);
      scene.setChargeable(p().hoeChargeable);
      scene.setSprinklerPreview(p().sprinklerPreview);
      scene.setPets(now.guardDogs, now.ownsCat);
      scene.setEmpireBuildings(now.empireBuildings);
      scene.setBuildMode(now.buildMode);
      scene.setBuildGhost(now.buildGhost);
      scene.setGrocery(now.grocery);
      scene.setGroceryGhost(now.groceryGhost);
      scene.setRestaurant(now.restaurant);
      scene.setRestaurantGhost(now.restaurantGhost);
      scene.setRodHeld(p().rodHeld);
      scene.setSmartHighlight(p().smartLit);
      scene.setMarketForSale(p().marketForSale);
      scene.setRayLetter(p().rayLetter);
      scene.setShelvesBare(p().shelvesBare);
      scene.setRainy(p().rainy);
      scene.setRainyDays(p().rainyDays);
      scene.setRevival(p().revival);
      scene.setHandHired(p().handHired);
      scene.setGreenhouse(p().greenhouse);
      scene.setGreenhouseGhost(p().greenhouseGhost);
      scene.setClockSource(() => p().clockHour());
      scene.setDaySource(() => p().clockDay());
      scene.setFarmClock(() => p().farmNow());

      const resize = () => {
        const next = size();
        // Resized first, so the scene works out its zoom (a room's depends on the canvas) from the new size.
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
      // Destroying the game tears the gauge down with it (its own shutdown
      // handler unbinds the host listeners), so there is nothing to close
      // here -- only the handle to drop, before the game it points into goes.
      gaugeRef.current = null;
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
      walkToPerson: (name) => sceneRef.current?.walkToPerson(name) ?? null,
      startTalk: (name) => sceneRef.current?.startTalk(name) ?? false,
      floatAt: (at, text, tone) => sceneRef.current?.floatAt(at, text, tone),
      setTravelerUnlocks: (unlocked) => sceneRef.current?.setTravelerUnlocks(unlocked),
      soilTiles: () => sceneRef.current?.soilTiles() ?? [],
      setSoil: (tiles) => sceneRef.current?.setSoil(tiles),
      placeSoilAt: (x, y) => sceneRef.current?.placeSoilAt(x, y) ?? false,
      removeSoilAt: (x, y) => sceneRef.current?.removeSoilAt(x, y) ?? false,
      previewSoilAt: (world) => sceneRef.current?.previewSoilAt(world),
      tapAt: (clientX, clientY) => sceneRef.current?.tapAt(clientX, clientY),
      mapPin: () => sceneRef.current?.mapPin() ?? null,
      currentPlace: () => sceneRef.current?.currentPlace() ?? "farmstead",
      enterKitchen: (state) => sceneRef.current?.enterKitchen(state),
      farmerTile: () => sceneRef.current?.farmerTile() ?? null,
      enterLounge: async () => {
        const scene = sceneRef.current;
        if (!scene) throw new Error("The world isn't ready.");
        await scene.enterLounge();
      },
      fieldPointFor: (x, y) => sceneRef.current?.fieldPointFor(x, y) ?? null,
      // A drag pans and a pinch zooms (scene.ts's free-camera section); these are the same moves without a gesture.
      zoomBy: (factor) => sceneRef.current?.zoomBy(factor),
      recenter: () => sceneRef.current?.recenter(),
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
      // Not drawn yet (see this file's header).
      endFishingCast: (outcome) => sceneRef.current?.endFishingCast(outcome),
      revealCatch: (fish) => sceneRef.current?.revealCatch(fish),
      startFishingGauge: (request) => {
        const game = gameRef.current;
        const host = hostRef.current;
        // No map booted (the player left, or Phaser is still loading): the
        // fight cannot happen, so hand the shell its close straight back
        // rather than leaving a cast it thinks is still running.
        if (!game || !host) {
          request.onClosed?.();
          return;
        }
        // Imported here, not at the top: the gauge scene imports Phaser, and
        // this file keeps Phaser out of the page bundle by loading it only
        // when the map boots (see the boot effect above).
        void (async () => {
          const fontFamily = getComputedStyle(host).getPropertyValue("--sa-font-pixel") || undefined;
          const [{ launchFishingGauge }] = await Promise.all([
            import("../stackacres/fishing-gauge-scene"),
            // Canvas words don't wait for a web font, so ask for it first. Never worth holding the fish for.
            fontFamily ? document.fonts.load(`700 20px ${fontFamily}`).catch(() => null) : null,
          ]);
          // Booted away while the chunk was in the air.
          if (gameRef.current !== game) {
            request.onClosed?.();
            return;
          }
          gaugeRef.current = launchFishingGauge(
            game,
            {
              species: request.species,
              water: request.water,
              hour: request.hour,
              known: request.known,
              raining: request.raining,
              fishingLevel: request.fishingLevel,
              host,
              dpr: host.clientWidth ? game.canvas.width / host.clientWidth : canvasDpr(),
              reducedMotion: window.matchMedia("(prefers-reduced-motion: reduce)").matches,
              fontFamily,
            },
            {
              onLanded: () => request.onLanded?.(),
              onEscaped: () => request.onEscaped?.(),
              // The water hides the whole farm, so the farm needn't be drawn under it.
              onCovered: (covered) => {
                if (gameRef.current === game) sceneRef.current?.sys.setVisible(!covered);
              },
              onClosed: () => {
                gaugeRef.current = null;
                request.onClosed?.();
              },
            },
          );
        })();
      },
      endHunt: () => scopeRef.current?.giveUp(),
      startHuntScope: (request) => {
        const game = gameRef.current;
        const host = hostRef.current;
        // No map booted (the player left, or Phaser is still loading): the
        // stalk cannot happen, so hand the shell its close straight back
        // rather than leaving one it thinks is still running.
        if (!game || !host) {
          request.onClosed?.();
          return;
        }
        // Imported here, not at the top, for the same reason the gauge is:
        // the scope scene imports Phaser, and this file keeps Phaser out of
        // the page bundle by loading it only when the map boots.
        void (async () => {
          const { launchHuntScope } = await import("./hunt-scope-scene");
          // Booted away while the chunk was in the air.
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
              // The stalk plays on the open map now, so the scene reads the
              // farmer's live position and a screen projection straight off
              // TopdownScene every frame rather than owning either itself.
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
  // Phaser's input manager is disabled. Intercept only an in-range tap
  // or an aiming hold before the map turns that press into a walk.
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
    // While a hunt is up the Use key works the shot instead of the square
    // underneath -- the farmer is still walking the open map (the joystick
    // keeps driving him), but a press opens the ring or catches the breath
    // and the release lets the shot go.
    const scope = scopeRef.current;
    if (scope) {
      if (down) scope.useDown();
      else scope.useUp();
      return;
    }
    sceneRef.current?.setUseHeld(down);
  }, []);

  useLayoutEffect(() => {
    sceneRef.current?.setUnits(sceneUnits);
  }, [sceneUnits]);

  useLayoutEffect(() => {
    sceneRef.current?.setSoil(soilTiles);
  }, [soilTiles]);

  useLayoutEffect(() => {
    sceneRef.current?.setWoodNodes(woodNodes);
  }, [woodNodes]);

  useLayoutEffect(() => {
    sceneRef.current?.setStoneNodes(stoneNodes);
  }, [stoneNodes]);

  useEffect(() => {
    sceneRef.current?.setForageNodes(forageNodes);
  }, [forageNodes]);

  useEffect(() => {
    sceneRef.current?.setLandObstacles(landObstacles);
  }, [landObstacles]);

  useEffect(() => {
    sceneRef.current?.setFences(fences);
  }, [fences]);

  useEffect(() => {
    sceneRef.current?.setSprinklers(sprinklers);
  }, [sprinklers]);

  useEffect(() => {
    sceneRef.current?.setPaths(paths);
  }, [paths]);

  useEffect(() => {
    sceneRef.current?.setChargeable(hoeChargeable);
  }, [hoeChargeable]);

  useEffect(() => {
    sceneRef.current?.setWorkPreview(workPreview);
  }, [workPreview]);

  useEffect(() => {
    sceneRef.current?.setSprinklerPreview(sprinklerPreview);
  }, [sprinklerPreview]);

  useEffect(() => {
    sceneRef.current?.setPets(guardDogs, ownsCat);
  }, [guardDogs, ownsCat]);

  useEffect(() => {
    sceneRef.current?.setEmpireBuildings(empireBuildings);
  }, [empireBuildings]);

  useLayoutEffect(() => {
    sceneRef.current?.setBuildMode(buildMode);
  }, [buildMode]);

  useLayoutEffect(() => {
    sceneRef.current?.setRodHeld(rodHeld);
  }, [rodHeld]);

  useEffect(() => {
    sceneRef.current?.setSmartHighlight(smartLit);
  }, [smartLit]);

  useEffect(() => {
    sceneRef.current?.setMarketForSale(marketForSale);
  }, [marketForSale]);
  useEffect(() => {
    sceneRef.current?.setRayLetter(rayLetter);
  }, [rayLetter]);
  useEffect(() => {
    sceneRef.current?.setShelvesBare(shelvesBare);
  }, [shelvesBare]);
  useEffect(() => {
    sceneRef.current?.setMillRunning(millRunning);
  }, [millRunning]);
  useEffect(() => {
    sceneRef.current?.setRainy(rainy);
  }, [rainy]);
  useEffect(() => {
    sceneRef.current?.setRevival(revival);
  }, [revival]);
  // Keyed on the days themselves, so a fresh array with the same days does not replan anyone.
  const rainyKey = rainyDays.join(",");
  useEffect(() => {
    sceneRef.current?.setRainyDays(rainyKey ? rainyKey.split(",").map(Number) : []);
  }, [rainyKey]);
  useEffect(() => {
    sceneRef.current?.setHandHired(handHired);
  }, [handHired]);
  const greenhouseTx = greenhouse?.tx;
  const greenhouseTy = greenhouse?.ty;
  useEffect(() => {
    sceneRef.current?.setGreenhouse(greenhouseTx === undefined || greenhouseTy === undefined ? null : { tx: greenhouseTx, ty: greenhouseTy });
  }, [greenhouseTx, greenhouseTy]);
  useEffect(() => {
    sceneRef.current?.setGreenhouseGhost(greenhouseGhost);
  }, [greenhouseGhost]);

  useEffect(() => {
    sceneRef.current?.setBuildGhost(buildGhost);
  }, [buildGhost]);

  useEffect(() => {
    sceneRef.current?.setGrocery(grocery);
  }, [grocery]);

  useEffect(() => {
    sceneRef.current?.setGroceryGhost(groceryGhost);
  }, [groceryGhost]);
  useLayoutEffect(() => {
    sceneRef.current?.setRestaurant(restaurant);
  }, [restaurant]);
  useLayoutEffect(() => {
    sceneRef.current?.setRestaurantGhost(restaurantGhost);
  }, [restaurantGhost]);

  useLayoutEffect(() => {
    if (celebrate) sceneRef.current?.celebrate([celebrate.unitId]);
  }, [celebrate]);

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
