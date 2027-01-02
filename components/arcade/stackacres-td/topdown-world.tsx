"use client";

import { useCallback, useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent, type RefObject } from "react";
import { serverNow } from "@/lib/stackacres/server-clock";
import { sameWoodsEncounter } from "@/lib/stackacres/deep-woods";
import { Binoculars } from "lucide-react";
import type { WoodsMarkStatus, WoodsPick } from "./deep-woods";
import type { FishingWater, FishingDepth } from "@/lib/stackacres/fishing";
import { BELT_TOOLS, WATER_TOOLS } from "@/lib/stackacres/toolbelt";
import type { FishingMiss } from "@/lib/stackacres/fishing-feedback";
import { FishingMissCard, LegendReleaseCard } from "../stackacres/stackacres-catch-card";
import { FishingSetup } from "./fishing-setup";
import { liveCareStreak, unitName } from "@/lib/stackacres/barn";
import { isLivestock } from "@/lib/stackacres/catalogue";
import { stackacresExchangeDay } from "@/lib/stackacres/exchange";
import type { StackAcresUnitSnapshot } from "@/lib/stackacres/units";
import type { Point } from "@/lib/stackacres-td/movement";
// Type-only, so neither Phaser nor the gauge scene lands in this file's
// bundle: both are loaded at runtime by the effect below.
import type * as PhaserNS from "phaser4";
import type { HuntAimScene } from "./hunt-aim-scene";
import { HUNT_MIN_STALK_MS, type HuntPick } from "@/lib/stackacres/hunt-shot";
import { WEAPON_LABELS, type HuntingWeapon } from "@/lib/stackacres/hunting";
import type { CastOut, HuntRequest, StackAcresSceneUnit } from "../stackacres/world-contract";
import type { StackAcresWorldProps } from "../stackacres/world-contract";
import { StackAcresJoystick } from "./joystick";
import { StackAcresDesktopControls } from "./desktop-controls";
import type { ViewAsk } from "@/lib/stackacres-td/keyboard-controls";
import { StackAcresGamepad } from "./gamepad-controls";
import { StackAcresUseKey } from "./use-key";
import { StackAcresIcon } from "../stackacres/stackacres-icon";
import { useInputMode } from "./use-input-mode";
import { useSecondFingerTap } from "./use-second-finger-tap";
import { cityResolution } from "./city-view";
import type { TopdownScene } from "./scene";

/** hunt-aim-scene.ts's own key, spelled out so this file never imports Phaser to know it. */
const HUNT_AIM_KEY = "stackacres-hunt-aim";

/** How often the map is asked whether the view has been taken off the farmer. */
const VIEW_CHECK_MS = 250;

const MIN_TILES_ACROSS = 20;
const MIN_TILES_DOWN = 13;

function canvasDpr(): number {
  return Math.max(1, Math.min(3, window.devicePixelRatio || 1));
}

function pickZoom(hostWidth: number, hostHeight: number, dpr: number): number {
  const across = Math.floor((hostWidth * dpr) / (MIN_TILES_ACROSS * 16));
  const down = Math.floor((hostHeight * dpr) / (MIN_TILES_DOWN * 16));
  return Math.max(1, Math.min(across, down));
}

function toSceneUnits(units: StackAcresUnitSnapshot[]): StackAcresSceneUnit[] {
  const today = stackacresExchangeDay(new Date(serverNow()));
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
    ...(isLivestock(unit.stock)
      ? {
          tended: unit.caredOn === today,
          trust: liveCareStreak({ caredOn: unit.caredOn ?? null, careStreak: unit.careStreak ?? 0, careBonus: 0 }, today),
          grown: unit.life?.grown,
          mother: unit.life?.mother,
          coat: unit.life?.coat,
          name: unitName(unit),
        }
      : null),
  }));
}

type CastResult =
  | { readonly miss: FishingMiss; readonly legend: boolean }
  | { readonly released: FishingWater; readonly accuracy: number };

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
    placement,
    guardDogs,
    ownsCat = false,
    empireBuildings,
    buildMode,
    buildGhost,
    grocery,
    groceryGhost,
    restaurant,
    restaurantGhost,
    house,
    houseGhost,
    fishingGear,
    smartLit,
    marketForSale,
    rayLetter,
    townGoal,
    boothBuilt,
    shelvesBare,
    millRunning,
    rainy,
    rainyDays,
    sky = "fair:0",
    revival,
    cityHomes,
    handHired,
    greenhouse,
    greenhouseGhost,
    offeredAcre,
    api,
  } = props;
  const hostRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<TopdownScene | null>(null);
  const gameRef = useRef<PhaserNS.Game | null>(null);
  /** The hunt going on, and the close-up of its shot once he has settled to aim. */
  const huntRef = useRef<HuntRequest | null>(null);
  const aimRef = useRef<HuntAimScene | null>(null);
  const openingAim = useRef<HuntRequest | null>(null);
  const woodsAim = useRef<WoodsPick | null>(null);
  const [woodsReach, setWoodsReach] = useState(false);
  const [inWoods, setInWoods] = useState(false);
  const lensesUp = useRef(false);
  const [binoculars, setBinoculars] = useState(false);
  const [woodsMark, setWoodsMark] = useState<WoodsMarkStatus | null>(null);
  const lensDrag = useRef<{ id: number; x: number; y: number; moved: boolean } | null>(null);
  const setLenses = useCallback((up: boolean) => {
    if (lensesUp.current === up) return;
    if (up && !sceneRef.current?.setBinoculars(true)) return;
    if (!up) sceneRef.current?.setBinoculars(false);
    lensesUp.current = up;
    lensDrag.current = null;
    setBinoculars(up);
  }, []);
  const readWoodsMark = useCallback(() => {
    const next = sceneRef.current?.woodsMarkStatus() ?? null;
    setWoodsMark((last) => last?.name === next?.name && last?.state === next?.state ? last : next);
  }, []);
  const markWoodsAnimal = useCallback((at: Point | null) => {
    sceneRef.current?.markWoodsAnimal(at);
    readWoodsMark();
  }, [readWoodsMark]);
  /** When the trail was found, by this page's clock. */
  const huntFrom = useRef(0);
  const [aiming, setAiming] = useState(false);
  /** The world has the farmer (a cast), so the stick and the Use key stand down. A stalk does not set this: it is
   *  walked with the stick, and the Use key settles him to aim. `aiming` puts them away for the shot itself. */
  const [choosingGear, setChoosingGear] = useState<CastOut | null>(null);
  const [depth, setDepth] = useState<FishingDepth>("midwater");
  /** The card once the line is in: what got away, or the legend he tagged. A landed fish has the farm's own card. */
  const [castResult, setCastResult] = useState<CastResult | null>(null);
  // Whether the view is off him by the player's own doing, which is when the way back is offered. Looked at a few
  // times a second: the map moves every frame, and this is one small button.
  const [viewOff, setViewOff] = useState(false);
  useEffect(() => {
    const timer = window.setInterval(() => {
      setViewOff(sceneRef.current?.viewIsOff ?? false);
      if (inWoods) readWoodsMark();
    }, VIEW_CHECK_MS);
    return () => window.clearInterval(timer);
  }, [inWoods, readWoodsMark]);
  const [castLocked, setCastLocked] = useState(false);
  const [hunting, setHunting] = useState<HuntingWeapon | null>(null);
  /** Something on the stalk is close enough for what he carries. */
  const [inReach, setInReach] = useState(false);

  /** Puts the hunt away, wherever it had got to, and wakes the map. `why` is how he lost them, or null after a shot. */
  const endHunt = useCallback((why: "gone" | "charged" | "left" | "nowhere" | null) => {
    const request = huntRef.current;
    if (!request) return;
    huntRef.current = null;
    openingAim.current = null;
    if (why === "left" && aimRef.current?.finishOnExit()) why = null;
    aimRef.current = null;
    setAiming(false);
    setHunting(null);
    setInReach(false);
    const game = gameRef.current;
    const scene = sceneRef.current;
    scene?.endHunt();
    if (game && scene) {
      if (game.scene.getScene(HUNT_AIM_KEY)) game.scene.remove(HUNT_AIM_KEY);
      scene.sys.setVisible(true);
      if (scene.sys.isPaused()) scene.sys.resume();
    }
    if (why) request.onLost?.(why);
    request.onClosed?.();
  }, []);

  /** He settles to aim: the map sleeps and the shot takes the canvas (hunt-aim-scene.ts). */
  const openShot = useCallback(async (pick: HuntPick) => {
    const request = huntRef.current;
    if (!request || aimRef.current || openingAim.current === request) return;
    openingAim.current = request;
    sceneRef.current?.setStick(null);
    setAiming(true);
    request.onAim?.(pick);
    // Imported here, not at the top: the scene imports Phaser, and this file keeps Phaser out of the page bundle.
    const aimModule = await import("./hunt-aim-scene").catch(() => null);
    if (huntRef.current !== request) return;
    openingAim.current = null;
    if (!aimModule) {
      endHunt("nowhere");
      return;
    }
    const game = gameRef.current;
    const scene = sceneRef.current;
    if (!game || !scene) {
      endHunt("nowhere");
      return;
    }
    let shot = false;
    aimRef.current = aimModule.launchHuntAim(
      game,
      {
        species: request.species,
        weapon: request.weapon,
        level: request.level,
        assist: request.assist,
        seed: request.seed,
        ...pick,
        hour: scene.huntHour(),
        raining: scene.isRaining,
        dpr: hostRef.current?.clientWidth ? game.canvas.width / hostRef.current.clientWidth : canvasDpr(),
        reducedMotion: window.matchMedia("(prefers-reduced-motion: reduce)").matches,
        practice: request.practice ?? false,
        holdMs: request.practice || request.encounter ? 0 : Math.max(0, HUNT_MIN_STALK_MS - (performance.now() - huntFrom.current)),
      },
      {
        onCue: (cue, miss) => request.onCue?.(cue, miss),
        onCall: () => request.onSound?.("whistle"),
        onDraw: () => request.onSound?.("draw"),
        onLoose: () => request.onSound?.("loose"),
        onLanded: (hit) => request.onSound?.(hit ? "hit" : "miss"),
        onResult: (arrows, result) => {
          if (arrows.length === 0) return;
          shot = true;
          request.onShot?.({ ...pick, arrows, result });
        },
        onDone: () => endHunt(shot ? null : "gone"),
        onBack: () => {
          // Not from inside the scene's own input handling.
          window.setTimeout(() => {
            if (huntRef.current !== request) return;
            aimRef.current = null;
            setAiming(false);
            game.scene.remove(HUNT_AIM_KEY);
            scene.sys.setVisible(true);
            scene.sys.resume();
            request.onBack?.();
          }, 0);
        },
      },
    );
    // The map stops being drawn and stepped while the shot has the canvas.
    scene.sys.setVisible(false);
    scene.sys.pause();
  }, [endHunt]);

  // The scene calls back into whatever the shell currently is, not whatever it was at boot.
  // A layout effect, like the pushes below: a Phaser frame can land between a
  // commit and a passive effect, and a tap in it would reach the previous
  // render's handlers with the previous render's crops.
  const sceneUnits = useMemo(() => toSceneUnits(units), [units]);
  const propsRef = useRef(props);
  const tryAim = useCallback((at: Point | null): boolean => {
    const scene = sceneRef.current;
    const current = huntRef.current;
    if (current && !current.encounter) {
      const picked = scene?.huntPick(at);
      if (picked) void openShot(picked);
      return !!picked;
    }
    const weapon = current?.weapon ?? propsRef.current.woodsWeapon;
    if (!weapon) return false;
    const target = scene?.woodsPick(at, weapon);
    if (!target) return !at && !!scene?.woodsMarkStatus();
    setLenses(false);
    if (current) void openShot(target.pick);
    else if (!woodsAim.current) {
      woodsAim.current = target;
      void propsRef.current.onWoodsAim(target.encounter).finally(() => {
        if (woodsAim.current === target) woodsAim.current = null;
      });
    }
    return true;
  }, [openShot, setLenses]);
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
      const [Phaser, { TopdownScene: SceneClass }] = await Promise.all([import("phaser4"), import("./scene")]);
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
          onLoadFailed: () => p().onLoadFailed(),
          onUseSquare: (square) => p().onUseSquare(square),
          onCancel: () => {
            endHunt("left");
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
          onTalkRemembered: () => p().onTalkRemembered(),
          giving: () => p().giving(),
          onTownChoices: (open) => p().onTownChoices(open),
          onGiftTo: (npc, line) => p().onGiftTo(npc, line),
          talkSituation: (npc) => p().talkSituation(npc),
          storyChapters: (npc) => p().storyChapters(npc),
          visitorOn: (day) => p().visitorOn(day),
          onStoryHeard: (npc, chapter) => p().onStoryHeard(npc, chapter),
          onHomeTap: (home) => p().onHomeTap?.(home),
          onRevivalTap: (institution) => p().onRevivalTap(institution),
          onGymTap: (station, at) => p().onGymTap(station, at),
          onSupplyBusTap: (area, at) => p().onSupplyBusTap(area, at),
          onSignpostTap: (postOffice) => p().onSignpostTap(postOffice),
          onRayLetterTap: () => p().onRayLetterTap(),
          onWorkshopTap: () => p().onWorkshopTap(),
          onWellTap: (at) => p().onWellTap(at),
          onOldCoopTap: (at) => p().onOldCoopTap(at),
          onAwaySpotTap: (unitId) => p().onAwaySpotTap(unitId),
          onDockTap: (at, cast) => p().onDockTap(at, cast),
          onCastOut: (cast) => {
            p().onCastOut(cast);
            void import("../stackacres/fishing-gauge-scene")
              .then(({ warmFishingArt }) => sceneRef.current && warmFishingArt(sceneRef.current))
              .catch(() => {});
          },
          onTreeTap: (nodeId, at) => p().onTreeTap(nodeId, at),
          maySwing: (at) => p().maySwing(at),
          onStoneTap: (nodeId, at) => p().onStoneTap(nodeId, at),
          onForageTap: (nodeId, at) => p().onForageTap(nodeId, at),
          onLandTap: (obstacleId, at) => p().onLandTap(obstacleId, at),
          onGreenhouseTap: () => p().onGreenhouseTap(),
          onRayTap: (at) => p().onRayTap(at),
          onFireTap: (id) => p().onFireTap(id),
          onHouseTap: (at) => p().onHouseTap(at),
          onBedTap: (at) => p().onBedTap(at),
          onMirrorTap: () => p().onMirrorTap(),
          onViewMoved: () => { setCastResult(null); p().onViewMoved(); },
          onPlaceEntered: (name) => {
            woodsAim.current = null;
            setLenses(false);
            setWoodsMark(null);
            setInWoods(name === "The Deep Woods");
            p().onPlaceEntered(name);
          },
          onInputLocked: setCastLocked,
          onChoosingGear: (cast) => { setCastResult(null); setChoosingGear(cast); },
          onHuntLeft: () => endHunt("left"),
          onWoodsLost: (charged) => endHunt(charged ? "charged" : "gone"),
          onWoodsReach: setWoodsReach,
          ownsBinoculars: () => p().ownsBinoculars,
          woodsWeapon: () => p().woodsWeapon,
          onNearWater: (near) => p().onNearWater(near),
          onFront: (probe) => p().onFront(probe),
          onBuildTap: (tile, pieceId) => p().onBuildTap(tile, pieceId),
          onJobBoardTap: () => p().onJobBoardTap(),
          onStoreDeskTap: (tab) => p().onStoreDeskTap(tab),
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
      scene.setUnits(toSceneUnits(now.units));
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
      scene.setPlacement(now.placement);
      scene.setPets(now.guardDogs, now.ownsCat ?? false);
      scene.setEmpireBuildings(now.empireBuildings);
      scene.setBuildMode(now.buildMode);
      scene.setBuildGhost(now.buildGhost);
      scene.setGrocery(now.grocery);
      scene.setGroceryGhost(now.groceryGhost);
      scene.setRestaurant(now.restaurant);
      scene.setRestaurantGhost(now.restaurantGhost);
      scene.setHouse(now.house);
      scene.setHouseGhost(now.houseGhost);
      scene.setFishingGear(now.fishingGear);
      scene.setSmartHighlight(now.smartLit);
      scene.setMarketForSale(now.marketForSale);
      scene.setRayLetter(now.rayLetter);
      scene.setTownGoal(now.townGoal);
      scene.setBoothBuilt(now.boothBuilt);
      scene.setShelvesBare(now.shelvesBare);
      scene.setMillRunning(now.millRunning);
      scene.setRainy(now.rainy);
      scene.setSky(now.sky ?? "fair:0");
      scene.setRainyDays(now.rainyDays);
      scene.setRevival(now.revival);
      scene.setCityHomes(now.cityHomes);
      scene.setHandHired(now.handHired);
      scene.setGreenhouse(now.greenhouse);
      scene.setGreenhouseGhost(now.greenhouseGhost);
      scene.setOfferedAcre(now.offeredAcre);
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
    })().catch((error: unknown) => {
      console.error("stackacres.world_failed", error);
      if (!cancelled) propsRef.current.onLoadFailed();
    });

    return () => {
      cancelled = true;
      observer?.disconnect();
      endHunt("left");
      sceneRef.current = null;
      gameRef.current = null;
      game?.destroy(true);
      if (process.env.NODE_ENV !== "production") {
        delete (window as unknown as { __stackacres?: unknown }).__stackacres;
      }
    };
  }, [getSaveKey, endHunt, setLenses]);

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
      mapPin: () => sceneRef.current?.mapPin() ?? null,
      enterKitchen: (state) => sceneRef.current?.enterKitchen(state),
      farmerTile: () => sceneRef.current?.farmerTile() ?? null,
      stepOutside: () => sceneRef.current?.stepOutside() ?? null,
      enterLounge: async () => {
        const scene = sceneRef.current;
        if (!scene) throw new Error("The world isn't ready.");
        await scene.enterLounge();
      },
      farmerAction: (action, impact) => sceneRef.current?.farmerAction(action, impact),
      rowImpact: (tiles, kind) => sceneRef.current?.rowImpact(tiles, kind),
      useFront: () => sceneRef.current?.useFront(),
      setHomecoming: (shot) => sceneRef.current?.setHomecoming(shot),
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
      castAgain: () => sceneRef.current?.castAgain(),
      dismissCatch: () => sceneRef.current?.dismissCatch(),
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
          const legend = request.legend ?? false;
          let result: CastResult | null = null;
          launchFishingGauge(
            game,
            {
              species: request.species,
              gear: request.gear,
              legend: request.legend,
              precision: request.precision,
              heirloom: request.heirloom,
              water: request.water,
              hour: request.hour,
              known: request.known,
              firstFish: request.firstFish,
              raining: request.raining,
              fishingLevel: request.fishingLevel,
              host,
              dpr: host.clientWidth ? game.canvas.width / host.clientWidth : canvasDpr(),
              reducedMotion: window.matchMedia("(prefers-reduced-motion: reduce)").matches,
              fontFamily,
            },
            {
              onLanded: (_, accuracy) => {
                if (legend) result = { released: request.water, accuracy };
                request.onLanded?.(accuracy);
              },
              onEscaped: (_, miss) => { result = { miss, legend }; request.onEscaped?.(); },
              // The water hides the whole farm, so the farm needn't be drawn under it.
              onCovered: (covered) => {
                if (gameRef.current === game) sceneRef.current?.sys.setVisible(!covered);
              },
              onClosed: () => {
                if (result && gameRef.current === game) setCastResult(result);
                request.onClosed?.();
              },
            },
          );
        })();
      },
      missLegend: (gear) => setCastResult({
        miss: { gear, title: "Missed the fin", hint: "Let go while the cast meter is in the gold." }, legend: true,
      }),
      startRoundUp: () => sceneRef.current?.startRoundUp() ?? 0,
      ringBell: () => sceneRef.current?.ringBell(),
      roundUpCount: () => sceneRef.current?.roundUpCount() ?? { together: 0, total: 0 },
      settleMoves: () => sceneRef.current?.settleMoves() ?? [],
      endRoundUp: (settled) => sceneRef.current?.endRoundUp(settled),
      animalReact: (unitId, cue) => sceneRef.current?.animalReact(unitId, cue),
      endHunt: () => endHunt("left"),
      startHunt: (request) => {
        const game = gameRef.current;
        const scene = sceneRef.current;
        // No map booted (the player left, or Phaser is still loading): there is nowhere to hunt.
        if (!game || !scene) {
          request.onLost?.("nowhere");
          request.onClosed?.();
          return;
        }
        endHunt("left");
        huntRef.current = request;
        huntFrom.current = performance.now();
        setHunting(request.weapon);
        if (request.practice) {
          void openShot({ antlers: true, stalk: 60, ...request.practiceSetup, young: false });
          return;
        }
        if (request.encounter) {
          const target = woodsAim.current;
          const current = target && sameWoodsEncounter(request.encounter, target.encounter) && scene.beginWoodsAim(target, request.weapon);
          if (!current) {
            endHunt("gone");
            return;
          }
          void openShot(current.pick);
          return;
        }
        const started = scene.startHunt({
          seed: request.seed,
          species: request.species,
          weapon: request.weapon,
          raining: scene.isRaining,
          onSound: (sound) => request.onSound?.(sound),
          onLost: (charged) => endHunt(charged ? "charged" : "gone"),
          onReach: setInReach,
        });
        if (!started) endHunt("nowhere");
      },
    }),
    [endHunt, openShot],
  );

  useInputMode();
  useSecondFingerTap();
  const cancel = useCallback(() => {
    if (lensesUp.current) {
      setLenses(false);
      return;
    }
    if (castResult) {
      setCastResult(null);
      return;
    }
    woodsAim.current = null;
    endHunt("left");
    sceneRef.current?.cancel();
    propsRef.current.onCancel();
  }, [endHunt, castResult, setLenses]);
  const onToolKey = useCallback((slot: number) => propsRef.current.onToolKey(slot), []);
  const onToolStep = useCallback((way: -1 | 1) => propsRef.current.onToolStep(way), []);
  const onLook = useCallback((dx: number, dy: number) => {
    if (lensesUp.current) sceneRef.current?.panBinoculars(dx, dy);
    else sceneRef.current?.lookBy(dx, dy);
  }, []);
  const onZoom = useCallback((ask: ViewAsk) => (ask === "reset" ? sceneRef.current?.resetView() : sceneRef.current?.zoomBy(ask)), []);
  const abortCast = useCallback(() => sceneRef.current?.abortCharge(), []);
  const aimCast = useCallback((push: Point | null) => {
    if (!push) return;
    sceneRef.current?.setCastSide(push.x ? (push.x < 0 ? "left" : "right") : (push.y < 0 ? "up" : "down"));
  }, []);
  const onTackleKey = useCallback((slot: number) => {
    const gear = WATER_TOOLS[slot - BELT_TOOLS.length - 1];
    if (gear && sceneRef.current?.canChangeTackle()) propsRef.current.onPickGear(gear);
  }, []);
  const onStick = useCallback((push: Point | null) => {
    if (aimRef.current) aimRef.current.setPush(push);
    else if (lensesUp.current) sceneRef.current?.setBinocularLook(push);
    else sceneRef.current?.setStick(push);
  }, []);
  // Phaser's input manager is disabled. The shot takes every press while it is up; during the stalk only a
  // tap on an animal he can see is taken, and everything else walks him as usual.
  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const at = (event: PointerEvent) => {
      const rect = host.getBoundingClientRect();
      return { x: event.clientX - rect.left, y: event.clientY - rect.top };
    };
    const down = (event: PointerEvent) => {
      const aim = aimRef.current;
      if (aim) {
        // Every finger counts up close: one aims, one holds his breath, one fires. The right button lowers the scope.
        event.stopImmediatePropagation();
        host.setPointerCapture(event.pointerId);
        const { x, y } = at(event);
        aim.press(x, y, event.pointerType === "mouse", event.pointerId, event.button);
        return;
      }
      if (event.button !== 0) return;
      if (tryAim({ x: event.clientX, y: event.clientY })) event.stopImmediatePropagation();
    };
    const move = (event: PointerEvent) => {
      const aim = aimRef.current;
      if (!aim) return;
      event.stopImmediatePropagation();
      const { x, y } = at(event);
      aim.move(x, y, event.pointerType === "mouse", event.pointerId);
    };
    const up = (event: PointerEvent) => {
      const aim = aimRef.current;
      if (!aim) return;
      event.stopImmediatePropagation();
      if (event.type === "pointercancel") aim.letDown(event.pointerId);
      else aim.release(event.pointerId);
    };
    const menu = (event: Event) => {
      if (aimRef.current) event.preventDefault();
    };
    host.addEventListener("contextmenu", menu);
    host.addEventListener("pointerdown", down, true);
    host.addEventListener("pointermove", move, true);
    host.addEventListener("pointerup", up, true);
    host.addEventListener("pointercancel", up, true);
    return () => {
      host.removeEventListener("pointerdown", down, true);
      host.removeEventListener("pointermove", move, true);
      host.removeEventListener("pointerup", up, true);
      host.removeEventListener("pointercancel", up, true);
      host.removeEventListener("contextmenu", menu);
    };
  }, [tryAim]);
  const onUseHeld = useCallback((down: boolean) => {
    // Up close the Use key raises and fires. On the stalk it puts the rifle on whatever is in front of him.
    if (aimRef.current) {
      if (down) aimRef.current.hold();
      else aimRef.current.release();
      return;
    }
    if (lensesUp.current) {
      if (down) markWoodsAnimal(null);
      return;
    }
    if (down && tryAim(null)) return;
    if (huntRef.current) return;
    sceneRef.current?.setUseHeld(down);
  }, [markWoodsAnimal, tryAim]);

  useScenePush(sceneRef, "setUnits", sceneUnits);
  useScenePush(sceneRef, "setSoil", soilTiles);
  useScenePush(sceneRef, "setWoodNodes", woodNodes);
  useScenePush(sceneRef, "setStoneNodes", stoneNodes);
  useScenePush(sceneRef, "setBuildMode", buildMode);
  useScenePush(sceneRef, "setFishingGear", fishingGear);
  useScenePush(sceneRef, "setFishingDepth", depth);
  useScenePush(sceneRef, "setRestaurant", restaurant);
  useScenePush(sceneRef, "setRestaurantGhost", restaurantGhost);
  useScenePush(sceneRef, "setHouse", house);
  useScenePush(sceneRef, "setHouseGhost", houseGhost);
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
  useScenePush(sceneRef, "setPlacement", placement);
  useLayoutEffect(() => {
    sceneRef.current?.setPets(guardDogs, ownsCat);
  }, [guardDogs, ownsCat]);
  useScenePush(sceneRef, "setEmpireBuildings", empireBuildings);
  useScenePush(sceneRef, "setSmartHighlight", smartLit);
  useScenePush(sceneRef, "setMarketForSale", marketForSale);
  useScenePush(sceneRef, "setRayLetter", rayLetter);
  useScenePush(sceneRef, "setTownGoal", townGoal);
  useScenePush(sceneRef, "setBoothBuilt", boothBuilt);
  useScenePush(sceneRef, "setShelvesBare", shelvesBare);
  useScenePush(sceneRef, "setMillRunning", millRunning);
  useScenePush(sceneRef, "setRainy", rainy);
  useScenePush(sceneRef, "setSky", sky);
  useScenePush(sceneRef, "setRevival", revival);
  useScenePush(sceneRef, "setCityHomes", cityHomes);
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
  useScenePush(sceneRef, "setOfferedAcre", offeredAcre);
  useScenePush(sceneRef, "setBuildGhost", buildGhost);
  useScenePush(sceneRef, "setGrocery", grocery);
  useScenePush(sceneRef, "setGroceryGhost", groceryGhost);

  const moveLenses = (event: ReactPointerEvent<HTMLDivElement>) => {
    const drag = lensDrag.current;
    if (!drag || drag.id !== event.pointerId) return;
    const dx = drag.x - event.clientX;
    const dy = drag.y - event.clientY;
    if (!drag.moved && Math.hypot(dx, dy) < 5) return;
    sceneRef.current?.panBinoculars(dx, dy);
    lensDrag.current = { id: drag.id, x: event.clientX, y: event.clientY, moved: true };
  };
  const canSpot = props.ownsBinoculars && inWoods && !castLocked && !aiming && !buildMode;
  const toggleBinoculars = useCallback(() => {
    if (canSpot) setLenses(!lensesUp.current);
  }, [canSpot, setLenses]);
  const binocularLabel = binoculars ? "Lower binoculars" : "Binoculars";
  const markCue = woodsMark?.state === "far" ? "Too far" : woodsMark?.state === "hidden" ? "Out of sight" : null;
  const heldWeapon = hunting ?? (inWoods && woodsReach ? props.woodsWeapon : undefined);

  return (
    <>
      <div ref={hostRef} className="sa-world sa-world-topdown" aria-hidden="true" />
      {binoculars && (
        <div className="sa-binocular-view" aria-hidden="true"
          onPointerDown={(event) => {
            if (event.button !== 0 || lensDrag.current) return;
            event.currentTarget.setPointerCapture(event.pointerId);
            lensDrag.current = { id: event.pointerId, x: event.clientX, y: event.clientY, moved: false };
          }}
          onPointerMove={moveLenses}
          onPointerUp={(event) => {
            const drag = lensDrag.current;
            if (drag?.id !== event.pointerId) return;
            lensDrag.current = null;
            if (!drag.moved) markWoodsAnimal({ x: event.clientX, y: event.clientY });
          }}
          onLostPointerCapture={(event) => {
            if (lensDrag.current?.id === event.pointerId) lensDrag.current = null;
          }}
        />
      )}
      {canSpot && (
        <div className="sa-binocular-tools" role={binoculars ? "toolbar" : "group"} aria-label="Wildlife spotting">
          <button type="button" className="sa-hunt-leave" aria-label={binocularLabel} title={binocularLabel}
            aria-pressed={binoculars} onClick={(event) => {
              if (event.detail > 0) event.currentTarget.blur();
              toggleBinoculars();
            }}><Binoculars size={19} aria-hidden="true" /></button>
          {binoculars && <button type="button" className="sa-hunt-leave" onClick={() => markWoodsAnimal(null)}>Mark animal</button>}
          {woodsMark && (
            <>
              <span className="sa-binocular-mark" role="status">{woodsMark.name}{markCue && ` · ${markCue}`}</span>
              {woodsMark.state === "ready" && props.woodsWeapon && (
                <button type="button" className="sa-hunt-leave" onClick={() => tryAim(null)}>Raise the {props.woodsWeapon}</button>
              )}
              <button type="button" className="sa-hunt-leave" aria-label="Clear animal mark" title="Clear animal mark" onClick={() => {
                sceneRef.current?.clearWoodsMark();
                readWoodsMark();
              }}>×</button>
            </>
          )}
        </div>
      )}
      {viewOff && !castLocked && !aiming && !binoculars && (
        <button type="button" className="sa-recentre" aria-label="Back to the farmer" title="Back to the farmer"
          onClick={(event) => {
            // A mouse click would leave this focused, and the next Space would press it again instead of farming.
            if (event.detail > 0) event.currentTarget.blur();
            sceneRef.current?.resetView();
            setViewOff(false);
          }}>
          <svg aria-hidden="true" viewBox="0 0 12 12" fill="currentColor" shapeRendering="crispEdges">
            <path d="M5 0h2v3H5zM5 9h2v3H5zM0 5h3v2H0zM9 5h3v2H9zM5 5h2v2H5z" />
          </svg>
        </button>
      )}
      {castResult && !castLocked && ("miss" in castResult ? (
        <FishingMissCard miss={castResult.miss} derby={castResult.legend ? null : props.angler.book.derby}
          onDone={() => setCastResult(null)} onRecast={() => sceneRef.current?.castAgain(castResult.legend)} />
      ) : (
        <LegendReleaseCard water={castResult.released} accuracy={castResult.accuracy} book={props.angler.book}
          onDone={() => setCastResult(null)} onRecast={() => sceneRef.current?.castAgain(true)} />
      ))}
      {choosingGear && (
        <FishingSetup
          cast={choosingGear}
          angler={props.angler}
          onTrack={(track) => sceneRef.current?.trackLegend(track)}
          onBack={() => sceneRef.current?.cancelAim()}
          onSide={(side) => sceneRef.current?.setCastSide(side)}
          onHeight={(height) => sceneRef.current?.setCastPanelHeight(height)}
          onCast={onUseHeld}
          onAbort={abortCast}
          gear={fishingGear ?? "rod"}
          depth={depth}
          run={props.fishingRun}
          baitHeld={props.baitHeld}
          baitOn={props.baitOn}
          onToggleBait={props.onToggleBait}
          onGear={props.onPickGear}
          onDepth={setDepth}
        />
      )}
      <StackAcresJoystick onStick={onStick} hidden={castLocked || aiming || binoculars} />
      <StackAcresDesktopControls
        onStick={choosingGear ? aimCast : onStick}
        onUseHeld={onUseHeld}
        onAbortUse={choosingGear ? abortCast : undefined}
        onToolKey={choosingGear ? onTackleKey : onToolKey}
        onZoom={onZoom}
        onCancel={cancel}
        hidden={castLocked && !choosingGear}
      />
      <StackAcresGamepad
        onStick={choosingGear ? aimCast : onStick}
        onUseHeld={onUseHeld}
        onAbortUse={choosingGear ? abortCast : undefined}
        onToolStep={onToolStep}
        onZoom={onZoom}
        onLook={onLook}
        onBinoculars={toggleBinoculars}
        onCancel={cancel}
        hidden={castLocked && !choosingGear}
        aiming={aiming}
      />
      {!choosingGear && <StackAcresUseKey
        onHeld={onUseHeld}
        label={heldWeapon ? `Raise the ${heldWeapon}` : props.useKeyLabel}
        word={heldWeapon ? WEAPON_LABELS[heldWeapon] : props.useKeyWord}
        icon={heldWeapon ? null : props.useKeyIcon}
        glyph={heldWeapon ? <StackAcresIcon name={`ico-${heldWeapon}`} size={30} /> : undefined}
        waiting={hunting !== null && !(inWoods ? woodsReach : inReach)}
        idle={props.useKeyIdle && !heldWeapon}
        hidden={castLocked || aiming || binoculars || buildMode}
      />}
    </>
  );
}
