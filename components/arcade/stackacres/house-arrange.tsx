"use client";

import { useCallback, useMemo, useRef, useState } from "react";
import { liftSound, setDownSound } from "@/lib/audio/stackacres-sfx";
import { intentOf, type Action } from "@/lib/stackacres/farm-actions";
import type { Cell } from "@/lib/stackacres/grocery-layout";
import {
  emptiedHouse,
  HOUSE_DOOR,
  HOUSE_GROUPS,
  HOUSE_ITEM_KINDS,
  HOUSE_ITEMS,
  HOUSE_PROBLEMS,
  houseFootprint,
  houseLayoutProblem,
  housePieceAt,
  houseSquareFor,
  isPlacedInHouse,
  withHousePiece,
  type HouseGroup,
  type HouseItemKind,
  type HousePlacement,
} from "@/lib/stackacres/house-layout";
import { ArrangeKey, BuildBar, FurnitureTray, PlacingBar } from "./build-bar";
import { HousePicture } from "./grocery-art";
import type { FarmActionResult } from "./farm-action-result";
import type { HouseGhost } from "./world-contract";

type Placing = { id: string | null; kind: HouseItemKind; tx: number; ty: number; stored: boolean };
type Mode = { at: "off" } | { at: "arrange" } | { at: "clearing" } | { at: "tray"; group: HouseGroup } | { at: "placing"; placing: Placing };

/** A change already drawn that the server has not answered yet. */
interface Edit {
  action: Action;
  apply: (layout: readonly HousePlacement[]) => readonly HousePlacement[];
}

/** The new piece in hand. Once put down it is `pending-1`, `pending-2` and so on until the server names it. */
const NEW = "new";
const PENDING = "pending-";
const pictureOf = (kind: HouseItemKind) => (kind === "chair" || kind === "armchair" ? `${kind}-r` : kind);

interface HouseArrange {
  layout: readonly HousePlacement[];
  buildMode: boolean;
  ghost: HouseGhost | null;
  onBuildTap: (tile: Cell) => void;
  controls: React.ReactNode;
  cancel: () => void;
}

/** Moving, storing and adding the furniture in the player's own house. */
export function useHouseArrange({
  active,
  covered,
  saved,
  act,
  farmerTile,
}: {
  active: boolean;
  /** A sheet or a dialog is up, so the Arrange key stays out of the way. */
  covered: boolean;
  saved: readonly HousePlacement[];
  act: (action: Action, options?: { after?: Promise<unknown> }) => Promise<FarmActionResult>;
  farmerTile: () => Cell | null;
}): HouseArrange {
  const [mode, setMode] = useState<Mode>({ at: "off" });
  const [edits, setEdits] = useState<readonly Edit[]>([]);
  const sending = useRef<Promise<unknown>>(Promise.resolve());
  const added = useRef(0);
  const [notice, setNotice] = useState<string | null>(null);

  if (!active && mode.at !== "off") setMode({ at: "off" });

  const layout = useMemo(() => edits.reduce((now, edit) => edit.apply(now), saved), [edits, saved]);
  const placing = mode.at === "placing" ? mode.placing : null;

  const problemAt = useCallback(
    (at: Placing): string | null => {
      const problem = houseLayoutProblem(withHousePiece(layout, { id: at.id ?? NEW, kind: at.kind, tx: at.tx, ty: at.ty }));
      return problem ? HOUSE_PROBLEMS[problem] : null;
    },
    [layout],
  );
  const problem = useMemo(() => (placing ? problemAt(placing) : null), [placing, problemAt]);
  const ghost = useMemo<HouseGhost | null>(
    () => (placing ? { id: placing.id ?? NEW, kind: placing.kind, tx: placing.tx, ty: placing.ty, ok: problem === null } : null),
    [placing, problem],
  );

  /** The nearest square that takes it without standing it on the farmer. */
  const startSpot = (kind: HouseItemKind, id: string | null): Cell => {
    const from = farmerTile() ?? HOUSE_DOOR;
    let best: { at: Cell; d: number } | null = null;
    for (let ty = 1; ty <= HOUSE_DOOR.ty; ty++) {
      for (let tx = 1; tx < 2 * HOUSE_DOOR.tx; tx++) {
        const d = Math.hypot(tx - from.tx, ty - from.ty);
        if (houseFootprint(kind, tx, ty).some((cell) => cell.tx === from.tx && cell.ty === from.ty)) continue;
        if ((best && d >= best.d) || problemAt({ id, kind, tx, ty, stored: false }) !== null) continue;
        best = { at: { tx, ty }, d };
      }
    }
    return best?.at ?? { tx: from.tx, ty: from.ty - 1 };
  };

  const onBuildTap = useCallback(
    (tile: Cell) => {
      if (mode.at === "placing") {
        setNotice(null);
        setMode({ at: "placing", placing: { ...mode.placing, ...houseSquareFor(mode.placing.kind, tile) } });
        return;
      }
      if (mode.at !== "arrange") return;
      const hit = housePieceAt(layout, tile);
      if (!hit || hit.id.startsWith(PENDING)) return;
      setNotice(null);
      setMode({ at: "placing", placing: { id: hit.id, kind: hit.kind, tx: hit.tx, ty: hit.ty, stored: false } });
    },
    [layout, mode],
  );

  /** Drawn at once. The server hears of them one at a time and in order, so a piece can go where another just stood. */
  const send = (edit: Edit) => {
    setEdits((now) => [...now, edit]);
    setNotice(null);
    setMode({ at: "arrange" });
    const before = sending.current;
    // Back and forth in one breath asks for the same thing twice, and the second is dropped as a double press if both are out.
    const repeat = edits.some((other) => intentOf(other.action) === intentOf(edit.action));
    const run = async () => {
      if (repeat) await Promise.allSettled([before]);
      const result = await act(edit.action, { after: before });
      setEdits((now) => now.filter((other) => other !== edit));
      if (!result.ok) setNotice(result.message);
    };
    sending.current = run();
  };

  const confirm = () => {
    if (!placing) return;
    const { id, kind, tx, ty } = placing;
    const now = problemAt(placing);
    if (now) {
      setNotice(now);
      return;
    }
    setDownSound();
    if (id !== null) send({ action: { action: "house-place", id, to: { tx, ty } }, apply: (was) => withHousePiece(was, { id, kind, tx, ty }) });
    else {
      const pending = `${PENDING}${++added.current}`;
      // Once the server's own copy is in the room, this one steps aside.
      const apply = (was: readonly HousePlacement[]) => (was.some((had) => had.kind === kind && had.tx === tx && had.ty === ty) ? was : [...was, { id: pending, kind, tx, ty }]);
      send({ action: { action: "house-add", kind, tx, ty }, apply });
    }
  };

  const putAway = () => {
    if (!placing || placing.id === null) return;
    const { id, kind } = placing;
    liftSound();
    send({ action: { action: "house-place", id, to: null }, apply: (was) => withHousePiece(was, { id, kind, tx: null, ty: null }) });
  };

  let controls: React.ReactNode = null;
  if (active) {
    const stored = layout.filter((piece) => !isPlacedInHouse(piece));
    const choose = (kind: HouseItemKind) => {
      setNotice(null);
      const id = stored.find((piece) => piece.kind === kind && !piece.id.startsWith(PENDING))?.id ?? null;
      setMode({ at: "placing", placing: { id, kind, ...startSpot(kind, id), stored: id !== null } });
    };
    controls = (
      <>
        {mode.at === "off" && !covered && <ArrangeKey onClick={() => setMode({ at: "arrange" })} />}
        {mode.at === "arrange" && (
          <BuildBar label="Arranging your house" problem={notice} say="Tap anything to move it.">
            <button type="button" className="sa-cta" onClick={() => { setNotice(null); setMode({ at: "tray", group: "rooms" }); }}>
              Add
            </button>
            <button type="button" className="sa-sheet-close" disabled={stored.length === layout.length} onClick={() => { setNotice(null); setMode({ at: "clearing" }); }}>
              Clear room
            </button>
            <button type="button" className="sa-sheet-close" onClick={() => setMode({ at: "off" })}>
              Done
            </button>
          </BuildBar>
        )}
        {mode.at === "clearing" && (
          <BuildBar label="Clearing the room" say="Put everything in storage? You can put it all back from Add.">
            <button type="button" className="sa-cta" onClick={() => send({ action: { action: "house-clear" }, apply: emptiedHouse })}>
              Clear it
            </button>
            <button type="button" className="sa-sheet-close" onClick={() => setMode({ at: "arrange" })}>
              Cancel
            </button>
          </BuildBar>
        )}
        {mode.at === "tray" && (
          <FurnitureTray
            label="Things for the house"
            groups={HOUSE_GROUPS}
            group={mode.group}
            onGroup={(group) => setMode({ at: "tray", group })}
            onChoose={choose}
            onClose={() => setMode({ at: "arrange" })}
            gold={0}
            unlimitedGold
            notes={null}
            items={HOUSE_ITEM_KINDS.filter((kind) => HOUSE_ITEMS[kind].group === mode.group).map((kind) => {
              const { label, max } = HOUSE_ITEMS[kind];
              const have = layout.filter((piece) => piece.kind === kind).length;
              const inStorage = stored.filter((piece) => piece.kind === kind).length;
              return { kind, def: { label, blurb: "", gold: 0, max }, picture: <HousePicture name={pictureOf(kind)} />, gives: null, have, inStorage, full: inStorage === 0 && have >= max };
            })}
          />
        )}
        {mode.at === "placing" && (
          <PlacingBar
            label={HOUSE_ITEMS[mode.placing.kind].label}
            notice={notice}
            problem={problem}
            say="Tap to move it. ✓ puts it here."
            storeLabel="Store"
            onConfirm={confirm}
            onStore={mode.placing.id !== null && !mode.placing.stored ? putAway : null}
            onCancel={() => setMode({ at: "arrange" })}
          />
        )}
      </>
    );
  }

  const cancel = () => setMode((now) => (now.at === "off" || now.at === "arrange" ? { at: "off" } : { at: "arrange" }));
  return { layout, buildMode: active && mode.at !== "off", ghost: active ? ghost : null, onBuildTap, controls, cancel };
}
