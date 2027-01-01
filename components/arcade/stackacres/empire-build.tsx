"use client";

import { useCallback, useMemo, useRef, useState } from "react";
import clsx from "clsx";
import { setDownSound } from "@/lib/audio/stackacres-sfx";
import { intentOf, type Action } from "@/lib/stackacres/farm-actions";
import { groundTakenFor, offLimitsGround, type FarmGround } from "@/lib/stackacres/building-ground";
import { inventoryQuantity, type StackAcresInventory } from "@/lib/stackacres/inventory";
import { machineItemNoun } from "@/lib/stackacres/machine-items";
import {
  EMPIRE_BUILDINGS,
  EMPIRE_BUILDING_KINDS,
  isCookingFire,
  isFree,
  isSoldIn,
  isWalkedOver,
  mapForArea,
  PLACEMENT_MESSAGES,
  buildingTiles,
  isPlaced,
  placementProblemForArea,
  type BuildingArea,
  type EmpireBuilding,
  type EmpireBuildingKind,
  type EmpireSnapshot,
  type PlacedEmpireBuilding,
  type Tile,
  yardIsFull,
} from "@/lib/stackacres/empire-buildings";
import { isYardDecor, YARD_DECOR, YARD_DECOR_GROUPS, type YardDecorGroup } from "@/lib/stackacres/yard-decor";
import { BuildBar, InStorage, PlacingBar } from "./build-bar";
import { StackAcresIcon } from "./stackacres-icon";
import { StackAcresPixelIcon } from "./stackacres-pixel-icon";
import { YardPicture } from "./yard-picture";
import type { FarmActionResult } from "./farm-action-result";
import type { BuildGhost } from "./world-contract";

type Placing =
  | { from: "buy"; area: BuildingArea; kind: EmpireBuildingKind; tx: number; ty: number }
  | { from: "owned"; area: BuildingArea; id: string; kind: EmpireBuildingKind; tx: number; ty: number; stored: boolean };

type Tab = "buildings" | YardDecorGroup;
const TABS: readonly { id: Tab; label: string }[] = [{ id: "buildings", label: "Buildings" }, ...YARD_DECOR_GROUPS];
const tabOf = (kind: EmpireBuildingKind): Tab => (isYardDecor(kind) ? YARD_DECOR[kind].group : "buildings");

type Mode = { at: "off" } | { at: "arrange" } | { at: "tray" } | { at: "placing"; placing: Placing };

/** A change already drawn that the server has not answered yet. */
interface Edit {
  action: Action;
  apply: (buildings: readonly EmpireBuilding[]) => readonly EmpireBuilding[];
}

/** A new piece is `pending-1`, `pending-2` and so on until the server names it. */
const PENDING = "pending-";

interface Wallet {
  gold: number;
  unlimitedGold: boolean;
  inventory: StackAcresInventory;
}

function shortOf(kind: EmpireBuildingKind, wallet: Wallet): string | null {
  const def = EMPIRE_BUILDINGS[kind];
  if (!wallet.unlimitedGold && wallet.gold < def.gold) return `${(def.gold - wallet.gold).toLocaleString()} more Gold`;
  for (const material of def.materials) {
    const have = inventoryQuantity(wallet.inventory, material.item);
    if (have < material.quantity) return `${(material.quantity - have).toLocaleString()} more ${machineItemNoun(material.item, material.quantity)}`;
  }
  return null;
}

function nearestFit(area: BuildingArea, want: Tile, fits: (at: Tile) => boolean): Tile {
  const map = mapForArea(area);
  for (let r = 0; r <= Math.max(map.width, map.height); r++) {
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
        const at = { tx: want.tx + dx, ty: want.ty + dy };
        if (fits(at)) return at;
      }
    }
  }
  return want;
}

interface EmpireBuildProps {
  active: boolean;
  area: BuildingArea;
  empire: EmpireSnapshot;
  inventory: StackAcresInventory;
  gold: number;
  unlimitedGold: boolean;
  act: (action: Action, options?: { after?: Promise<unknown> }) => Promise<FarmActionResult>;
  farmerTile: () => Tile | null;
  ground: FarmGround;
  ownedAcres: readonly string[];
}

interface EmpireBuild {
  shown: PlacedEmpireBuilding[];
  buildMode: boolean;
  cancel: () => void;
  ghost: BuildGhost | null;
  open: () => void;
  setUpFire: () => void;
  onBuildTap: (tile: Tile, pieceId?: string | null) => void;
  controls: React.ReactNode;
}

export function useEmpireBuild({ active, area, empire, inventory, gold, unlimitedGold, act, farmerTile, ground, ownedAcres }: EmpireBuildProps): EmpireBuild {
  const taken = useMemo(() => ({ building: groundTakenFor("barn", area, ground), decor: groundTakenFor("bucket", area, ground) }), [area, ground]);
  const [mode, setMode] = useState<Mode>({ at: "off" });
  const [tab, setTab] = useState<Tab>("buildings");
  const [edits, setEdits] = useState<readonly Edit[]>([]);
  const sending = useRef<Promise<unknown>>(Promise.resolve());
  const added = useRef(0);
  const [notice, setNotice] = useState<string | null>(null);

  const [wasActive, setWasActive] = useState(active);
  if (active !== wasActive) {
    setWasActive(active);
    if (!active) setMode({ at: "off" });
  }

  const wallet: Wallet = { gold, unlimitedGold, inventory };
  const offLimits = useMemo(() => offLimitsGround(area, new Set(ownedAcres)), [area, ownedAcres]);

  const buildings = useMemo(() => edits.reduce((now, edit) => edit.apply(now), empire.buildings as readonly EmpireBuilding[]), [edits, empire.buildings]);
  const placed = useMemo(() => buildings.filter(isPlaced), [buildings]);
  const stored = useMemo(() => buildings.filter((b) => !isPlaced(b) && (b.area ?? "empire") === area), [buildings, area]);

  const placing = mode.at === "placing" ? mode.placing : null;
  // A building being moved stays solid where it stands, or a cancel could drop it back on top of the farmer.
  const shown = useMemo(() => placed.filter((b) => (b.area ?? "empire") === area), [placed, area]);

  const problemAmong = useCallback(
    (among: readonly PlacedEmpireBuilding[], kind: EmpireBuildingKind, at: Tile, movingId: string | null): string | null => {
      const farmer = farmerTile();
      if (farmer && !isWalkedOver(kind) && buildingTiles(kind, at.tx, at.ty).some((t) => t.tx === farmer.tx && t.ty === farmer.ty)) {
        return "Step out of the way first.";
      }
      const rule = placementProblemForArea(area, kind, at.tx, at.ty, among, movingId, farmer ? [farmer] : [], isYardDecor(kind) ? taken.decor : taken.building, offLimits);
      return rule ? PLACEMENT_MESSAGES[rule] : null;
    },
    [area, farmerTile, taken, offLimits],
  );
  const spotProblem = useCallback(
    (kind: EmpireBuildingKind, at: Tile, movingId: string | null) => problemAmong(placed, kind, at, movingId),
    [problemAmong, placed],
  );

  const problem = useMemo(() => (placing ? spotProblem(placing.kind, placing, placing.from === "owned" ? placing.id : null) : null), [placing, spotProblem]);

  const movingId = placing?.from === "owned" ? placing.id : null;
  const ghostKind = placing?.kind;
  const ghostTx = placing?.tx;
  const ghostTy = placing?.ty;
  const ghost = useMemo<BuildGhost | null>(
    () =>
      ghostKind !== undefined && ghostTx !== undefined && ghostTy !== undefined
        ? { movingId, kind: ghostKind, tx: ghostTx, ty: ghostTy, ok: problem === null }
        : null,
    [movingId, ghostKind, ghostTx, ghostTy, problem],
  );

  const startSpot = useCallback(
    (kind: EmpireBuildingKind, movingIdNow: string | null): Tile => {
      const def = EMPIRE_BUILDINGS[kind];
      const farmer = farmerTile() ?? mapForArea(area).spawn;
      const want = { tx: farmer.tx - (def.doorDx ?? 0), ty: farmer.ty - def.h - 1 };
      return nearestFit(area, want, (at) => spotProblem(kind, at, movingIdNow) === null);
    },
    [area, farmerTile, spotProblem],
  );

  const onBuildTap = useCallback(
    (tile: Tile, pieceId?: string | null) => {
      if (mode.at === "placing") {
        const def = EMPIRE_BUILDINGS[mode.placing.kind];
        setNotice(null);
        setMode({ at: "placing", placing: { ...mode.placing, tx: tile.tx - Math.floor(def.w / 2), ty: tile.ty - Math.floor(def.h / 2) } });
        return;
      }
      if (mode.at !== "arrange") return;
      const hit = shown.find((b) => buildingTiles(b.kind, b.tx, b.ty).some((t) => t.tx === tile.tx && t.ty === tile.ty)) ?? shown.find((b) => b.id === pieceId);
      if (!hit || hit.id.startsWith(PENDING)) return;
      setNotice(null);
      setMode({ at: "placing", placing: { from: "owned", area, id: hit.id, kind: hit.kind, tx: hit.tx, ty: hit.ty, stored: false } });
    },
    [area, mode, shown],
  );

  /** Drawn at once. The server hears of them one at a time and in order, so a piece can go where another just stood. */
  const send = (edit: Edit, next: Mode = { at: "arrange" }) => {
    setEdits((now) => [...now, edit]);
    setNotice(null);
    setMode(next);
    const before = sending.current;
    // The same thing asked twice at once is dropped as a double press, so the second waits for the first to be done.
    const repeat = edits.some((other) => intentOf(other.action) === intentOf(edit.action));
    const run = async () => {
      if (repeat) await Promise.allSettled([before]);
      const result = await act(edit.action, { after: before });
      setEdits((now) => now.filter((other) => other !== edit));
      if (!result.ok) setNotice(result.message);
    };
    sending.current = run().catch(() => setEdits((now) => now.filter((other) => other !== edit)));
  };

  const confirm = () => {
    if (!placing) return;
    const now = spotProblem(placing.kind, placing, placing.from === "owned" ? placing.id : null);
    if (now) {
      setNotice(now);
      return;
    }
    const { kind, tx, ty } = placing;
    const at = placing.area;
    let edit: Edit;
    if (placing.from === "buy") {
      const id = `${PENDING}${++added.current}`;
      edit = {
        action: { action: "buy-building", area: at, kind, tx, ty },
        // Once the server's own copy is standing there, this one steps aside.
        apply: (was) => (was.some((b) => b.kind === kind && (b.area ?? "empire") === at && b.tx === tx && b.ty === ty) ? was : [...was, { id, area: at, kind, tx, ty }]),
      };
    } else {
      const { id } = placing;
      edit = { action: { action: "place-building", id, tx, ty }, apply: (was) => was.map((b) => (b.id === id ? { ...b, tx, ty } : b)) };
    }
    const more = isFree(kind) && (placing.from === "buy" || placing.stored);
    setDownSound();
    send(edit, isCookingFire(kind) ? { at: "off" } : more ? another(edit, kind, { tx, ty }) : undefined);
  };

  /** Another of the same, next to the last one, so a row of trees takes no trips to the tray. */
  const another = (edit: Edit, kind: EmpireBuildingKind, last: Tile): Mode => {
    const after = edit.apply(buildings);
    const standing = after.filter(isPlaced);
    if (isYardDecor(kind) && yardIsFull(standing)) return { at: "arrange" };
    const id = after.find((b) => b.kind === kind && !isPlaced(b) && (b.area ?? "empire") === area)?.id ?? null;
    const spot = nearestFit(area, { tx: last.tx + EMPIRE_BUILDINGS[kind].w, ty: last.ty }, (at) => problemAmong(standing, kind, at, id) === null);
    return { at: "placing", placing: id === null ? { from: "buy", area, kind, ...spot } : { from: "owned", area, id, kind, ...spot, stored: true } };
  };

  const pickUp = () => {
    if (!placing || placing.from !== "owned" || placing.stored) return;
    const { id } = placing;
    send({ action: { action: "pick-up-building", id }, apply: (was) => was.map((b) => (b.id === id ? { ...b, tx: null, ty: null } : b)) });
  };

  const choose = (kind: EmpireBuildingKind) => {
    if (isYardDecor(kind) && yardIsFull(placed)) {
      setNotice(PLACEMENT_MESSAGES.full);
      setMode({ at: "arrange" });
      return;
    }
    setNotice(null);
    const inStorage = stored.find((b) => b.kind === kind);
    if (inStorage) {
      const spot = startSpot(kind, inStorage.id);
      setMode({ at: "placing", placing: { from: "owned", area, id: inStorage.id, kind, ...spot, stored: true } });
      return;
    }
    setMode({ at: "placing", placing: { from: "buy", area, kind, ...startSpot(kind, null) } });
  };

  const open = useCallback(() => setMode({ at: "arrange" }), []);

  const listed = EMPIRE_BUILDING_KINDS.filter((kind) => isSoldIn(kind, area) || stored.some((b) => b.kind === kind));
  const tabs = area === "homestead" ? TABS : [];
  const showing = tabs.length > 0 ? listed.filter((kind) => tabOf(kind) === tab) : listed;

  let controls: React.ReactNode = null;
  if (active) {
    controls = (
      <>
        {mode.at === "arrange" && (
          <BuildBar label="Building" problem={notice} say={shown.length > 0 ? "Tap a building to carry it." : "Chop trees for Wood and break boulders for Stone."}>
            <button type="button" className="sa-cta" onClick={() => setMode({ at: "tray" })}>
              Add
            </button>
            <button type="button" className="sa-sheet-close" onClick={() => setMode({ at: "off" })}>
              Done
            </button>
          </BuildBar>
        )}
        {mode.at === "tray" && (
          <div className="sa-build-tray-wrap">
            <section className="sa-sheet sa-build-tray" aria-label="Buildings">
              <header className="sa-sheet-head sa-build-tray-head">
                {tabs.length === 0 ? (
                  <h2>Buildings</h2>
                ) : (
                  <div className="sa-grocery-tray-tabs" role="tablist" aria-label="What to add">
                    {tabs.map(({ id, label }) => (
                      <button key={id} type="button" role="tab" aria-selected={tab === id} className={clsx("sa-grocery-tray-tab", tab === id && "is-on")} onClick={() => setTab(id)}>
                        {label}
                      </button>
                    ))}
                  </div>
                )}
                <button type="button" className="sa-sheet-close" onClick={() => setMode({ at: "arrange" })}>
                  Close
                </button>
              </header>
              {tabs.length > 0 && tab !== "buildings" && <p className="sa-build-note">{tab === "comforts" ? "Tap a placed fire to cook." : "These are just for looks."}</p>}
              <ul key={tab} className="sa-build-list">
                {showing.map((kind) => {
                  const def = EMPIRE_BUILDINGS[kind];
                  const inStorage = stored.filter((b) => b.kind === kind).length;
                  const short = inStorage > 0 ? null : shortOf(kind, wallet);
                  return (
                    <li key={kind} className="sa-build-item">
                      {isYardDecor(kind) ? (
                        <YardPicture kind={kind} />
                      ) : (
                        // eslint-disable-next-line @next/next/no-img-element -- small generated pixel-art preview
                        <img className="sa-build-pic" src={kind === "fence" ? "/stackacres-td/common/fence.png" : `/stackacres-td/common/building-${kind}.png`} alt="" />
                      )}
                      <div className="sa-build-about">
                        <h3>{def.label}</h3>
                        {def.blurb && <p>{def.blurb}</p>}
                        {inStorage > 0 ? (
                          <InStorage count={inStorage} />
                        ) : isFree(kind) ? (
                          <p className="sa-build-cost">Free</p>
                        ) : (
                          <p className="sa-build-cost">
                            <span className={clsx(!unlimitedGold && gold < def.gold && "is-short")}>
                              <StackAcresPixelIcon name="coin" />
                              {def.gold.toLocaleString()}
                            </span>
                            {def.materials.map((material) => {
                              const have = inventoryQuantity(wallet.inventory, material.item);
                              return (
                                <span key={material.item} className={clsx(have < material.quantity && "is-short")}>
                                  {material.item === "wood" ? <StackAcresPixelIcon name="wood" /> : <StackAcresIcon name={material.item === "stone" ? "ico-stone" : "ico-straw"} size={24} />}
                                  {have.toLocaleString()} / {material.quantity.toLocaleString()}
                                </span>
                              );
                            })}
                          </p>
                        )}
                      </div>
                      <button type="button" className="sa-cta" disabled={short !== null} onClick={() => choose(kind)}>
                        {inStorage > 0 ? "Place" : short ? `Need ${short}` : isFree(kind) ? "Add" : "Buy"}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </section>
          </div>
        )}
        {mode.at === "placing" && (
          <PlacingBar
            label={EMPIRE_BUILDINGS[mode.placing.kind].label}
            notice={notice}
            problem={problem}
            say={isCookingFire(mode.placing.kind) ? "✓ sets it down for free. Tap the fire to cook." : mode.placing.from === "buy" && !isFree(mode.placing.kind) ? `Tap to move it. ✓ builds the ${EMPIRE_BUILDINGS[mode.placing.kind].label} here.` : "Walk or tap to aim. ✓ sets it down for free."}
            storeLabel="Store"
            onConfirm={confirm}
            onStore={mode.placing.from === "owned" && !mode.placing.stored ? pickUp : null}
            onCancel={() => setMode({ at: "arrange" })}
          />
        )}
      </>
    );
  }

  const cancel = () => setMode((now) => (now.at === "tray" || now.at === "placing" ? { at: "arrange" } : { at: "off" }));
  return { shown, buildMode: active && mode.at !== "off", ghost: active ? ghost : null, open, setUpFire: () => choose("campfire"), onBuildTap, controls, cancel };
}
