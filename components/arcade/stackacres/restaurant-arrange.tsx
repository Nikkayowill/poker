"use client";

import { useCallback, useMemo, useState } from "react";
import type { Action } from "@/lib/stackacres/farm-actions";
import type { Cell } from "@/lib/stackacres/grocery-layout";
import type { RestaurantState } from "@/lib/stackacres/restaurant";
import {
  RESTAURANT_ARRANGE_MESSAGES,
  RESTAURANT_ITEMS,
  MAX_SEATS,
  chairsOwned,
  RESTAURANT_ITEM_KINDS,
  RESTAURANT_ROOM,
  isPlacedPiece,
  pictureOf,
  pieceAt,
  pieceFootprint,
  restaurantLayoutProblem,
  restaurantPlan,
  withPiece,
  type RestaurantItemKind,
  type RestaurantPlacement,
} from "@/lib/stackacres/restaurant-layout";
import { guestsFor, hoursFor, tipRate } from "@/lib/stackacres/restaurant-shift";
import { ArrangeKey, BuildBar, FurnitureTray, PlacingBar } from "./build-bar";
import { RestaurantPicture } from "./grocery-art";
import type { ContractActionResult } from "./TownContractsModal";
import type { RestaurantGhost } from "./world-contract";

/**
 * Furnishing the restaurant (lib/stackacres/restaurant-layout.ts), in the same shape as arranging the Market
 * (grocery-arrange.tsx): a tap picks a piece up, the tray buys new ones or takes them out of storage, and the
 * piece shows see-through over green or red squares until it is put down. Only between shifts. The room's
 * walking squares are worked out again when the owner is done, not while a piece is being moved about.
 */

type Placing = { id: string | null; kind: RestaurantItemKind; tx: number; ty: number; stored: boolean };
type Group = "working" | "decor";
type Mode = { at: "off" } | { at: "arrange" } | { at: "tray"; group: Group } | { at: "placing"; placing: Placing };

const NEW = "pending-new";
const TRAY_GROUPS = [
  { id: "working", label: "Furniture" },
  { id: "decor", label: "Decor" },
] as const;

export interface RestaurantArrange {
  layout: readonly RestaurantPlacement[] | null;
  buildMode: boolean;
  cancel: () => void;
  ghost: RestaurantGhost | null;
  onBuildTap: (tile: Cell) => void;
  open: () => void;
  controls: React.ReactNode;
}

export function useRestaurantArrange({
  active,
  serving,
  state,
  gold,
  unlimitedGold,
  act,
  farmerTile,
}: {
  /** The farmer is in the restaurant and owns it. */
  active: boolean;
  /** A shift is on, so the floor is left alone. */
  serving: boolean;
  state: RestaurantState | null;
  gold: number;
  unlimitedGold: boolean;
  act: (action: Action) => Promise<ContractActionResult>;
  farmerTile: () => Cell | null;
}): RestaurantArrange {
  const [mode, setMode] = useState<Mode>({ at: "off" });
  const [pending, setPending] = useState<RestaurantPlacement | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Leaving the room, or guests coming in, puts everything down.
  const allowed = active && !serving;
  if (!allowed && mode.at !== "off") setMode({ at: "off" });

  const saved = state?.layout ?? null;
  const layout = useMemo(() => (saved && pending ? withPiece(saved, pending) : saved), [saved, pending]);
  const placing = mode.at === "placing" ? mode.placing : null;

  const problemAt = useCallback(
    (at: Placing): string | null => {
      if (!layout) return null;
      // A rug, a picture or a small plant stops nobody, so where the farmer stands only matters for the rest.
      const farmer = RESTAURANT_ITEMS[at.kind].solid ? farmerTile() : null;
      if (farmer && pieceFootprint(at.kind, at.tx, at.ty).some((c) => c.tx === farmer.tx && c.ty === farmer.ty)) return "Step out of the way first.";
      const rule = restaurantLayoutProblem(withPiece(layout, { id: at.id ?? NEW, kind: at.kind, tx: at.tx, ty: at.ty }), farmer ? [farmer] : []);
      return rule ? RESTAURANT_ARRANGE_MESSAGES[rule] : null;
    },
    [farmerTile, layout],
  );
  const problem = useMemo(() => (placing ? problemAt(placing) : null), [placing, problemAt]);
  const ghost = useMemo<RestaurantGhost | null>(
    () => (placing ? { id: placing.id ?? NEW, kind: placing.kind, tx: placing.tx, ty: placing.ty, ok: problem === null } : null),
    [placing, problem],
  );

  /** The nearest spot to the farmer where it fits. */
  const startSpot = (kind: RestaurantItemKind, id: string | null): Cell => {
    const from = farmerTile() ?? { tx: 17, ty: 11 };
    let best: { at: Cell; d: number } | null = null;
    for (let ty = 1; ty < RESTAURANT_ROOM.height; ty++) {
      for (let tx = 1; tx < RESTAURANT_ROOM.width; tx++) {
        const d = Math.hypot(tx - from.tx, ty - from.ty);
        if ((best && d >= best.d) || problemAt({ id, kind, tx, ty, stored: false }) !== null) continue;
        best = { at: { tx, ty }, d };
      }
    }
    return best?.at ?? { tx: from.tx, ty: from.ty - 1 };
  };

  const onBuildTap = useCallback(
    (tile: Cell) => {
      if (!layout) return;
      if (mode.at === "placing") {
        const { w, h } = RESTAURANT_ITEMS[mode.placing.kind];
        setNotice(null);
        setMode({ at: "placing", placing: { ...mode.placing, tx: tile.tx - Math.floor((w - 1) / 2), ty: tile.ty - Math.floor((h - 1) / 2) } });
        return;
      }
      if (mode.at !== "arrange") return;
      const hit = pieceAt(layout, tile);
      if (!hit || hit.id === NEW) return;
      setNotice(null);
      setMode({ at: "placing", placing: { id: hit.id, kind: hit.kind, tx: hit.tx, ty: hit.ty, stored: false } });
    },
    [layout, mode],
  );

  const send = async (action: Action, guess: RestaurantPlacement) => {
    setPending(guess);
    setNotice(null);
    setMode({ at: "arrange" });
    const result = await act(action);
    setPending(null);
    if (!result.ok) setNotice(result.message);
  };

  const confirm = () => {
    if (!placing) return;
    const { id, kind, tx, ty } = placing;
    const now = problemAt(placing);
    if (now) setNotice(now);
    else if (id === null) void send({ action: "restaurant-furnish", kind, tx, ty }, { id: NEW, kind, tx, ty });
    else void send({ action: "restaurant-place", id, to: { tx, ty } }, { id, kind, tx, ty });
  };

  const putAway = () => {
    if (!placing || placing.id === null || !layout) return;
    const away = { id: placing.id, kind: placing.kind, tx: null, ty: null };
    void send({ action: "restaurant-place", id: placing.id, to: null }, away);
  };

  const open = useCallback(() => {
    setNotice(null);
    setMode({ at: "tray", group: "working" });
  }, []);

  let controls: React.ReactNode = null;
  if (active && layout) {
    const stored = layout.filter((item) => !isPlacedPiece(item));
    const choose = (kind: RestaurantItemKind) => {
      setNotice(null);
      const id = stored.find((item) => item.kind === kind)?.id ?? null;
      setMode({ at: "placing", placing: { id, kind, ...startSpot(kind, id), stored: id !== null } });
    };
    const { ambiance, seats } = restaurantPlan(layout);
    const venue = state?.shift.venue;
    const hours = hoursFor(venue);
    controls = (
      <>
        {mode.at === "off" && !serving && <ArrangeKey onClick={() => setMode({ at: "arrange" })} />}
        {mode.at === "arrange" && (
          <BuildBar label="Arranging the restaurant" problem={notice} say="Tap anything to move it.">
            <button type="button" className="sa-cta" onClick={open}>
              Add
            </button>
            <button type="button" className="sa-sheet-close" onClick={() => setMode({ at: "off" })}>
              Done
            </button>
          </BuildBar>
        )}
        {mode.at === "tray" && (
          <FurnitureTray
            label="Furniture and decor"
            groups={TRAY_GROUPS}
            group={mode.group}
            onGroup={(group) => setMode({ at: "tray", group })}
            onChoose={choose}
            onClose={() => setMode({ at: "arrange" })}
            gold={gold}
            unlimitedGold={unlimitedGold}
            notes={
              <>
                <p className="sa-grocery-tray-appeal">
                  Ambiance <strong>{ambiance}</strong>: tips up to {Math.round(tipRate(ambiance) * 100)}% of the bill.
                </p>
                <p className="sa-grocery-tray-appeal">
                  Seats <strong>{seats.length}</strong>: {guestsFor("lunch", seats.length, venue)} guests at {hours.lunch.label.toLowerCase()},{" "}
                  {guestsFor("dinner", seats.length, venue)} at {hours.dinner.label.toLowerCase()}. More guests use more ingredients.
                </p>
              </>
            }
            items={RESTAURANT_ITEM_KINDS.filter((kind) => RESTAURANT_ITEMS[kind].group === mode.group).map((kind) => {
              const def = RESTAURANT_ITEMS[kind];
              const have = layout.filter((item) => item.kind === kind).length;
              const inStorage = stored.filter((item) => item.kind === kind).length;
              return {
                kind,
                def,
                have,
                inStorage,
                picture: <RestaurantPicture name={pictureOf(kind, venue)} />,
                gives: def.ambiance > 0 ? `Ambiance +${def.ambiance}` : null,
                full: inStorage === 0 && (have >= def.max || (def.role === "chair" && chairsOwned(layout) >= MAX_SEATS)),
              };
            })}
          />
        )}
        {mode.at === "placing" && (
          <PlacingBar
            label={RESTAURANT_ITEMS[mode.placing.kind].label}
            notice={notice}
            problem={problem}
            say={mode.placing.id === null ? `Tap to move it. ✓ buys it for ${RESTAURANT_ITEMS[mode.placing.kind].gold.toLocaleString()} Gold.` : "Tap to move it. ✓ puts it here."}
            storeLabel="Store"
            onConfirm={confirm}
            onStore={mode.placing.id !== null && !mode.placing.stored ? putAway : null}
            onCancel={() => setMode({ at: "arrange" })}
          />
        )}
      </>
    );
  }

  /** One step back: out of placing to arranging, then out. */
  const cancel = () => setMode((now) => (now.at === "tray" || now.at === "placing" ? { at: "arrange" } : { at: "off" }));
  return { layout, buildMode: allowed && mode.at !== "off", ghost: allowed ? ghost : null, onBuildTap, open, controls, cancel };
}
