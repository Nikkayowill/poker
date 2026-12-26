"use client";

import { useCallback, useMemo, useState } from "react";
import clsx from "clsx";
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
import { RestaurantPicture } from "./grocery-art";
import { StackAcresPixelIcon } from "./stackacres-pixel-icon";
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
        {mode.at === "off" && !serving && (
          <button type="button" className="sa-build-open" onClick={() => setMode({ at: "arrange" })}>
            <StackAcresPixelIcon name="build" />
            <span>Arrange</span>
          </button>
        )}
        {mode.at === "arrange" && (
          <div className="sa-build-bar" role="toolbar" aria-label="Arranging the restaurant">
            <p className={clsx("sa-build-say", notice && "is-problem")}>{notice ?? "Tap anything to move it."}</p>
            <div className="sa-build-keys">
              <button type="button" className="sa-cta" onClick={open}>
                Add
              </button>
              <button type="button" className="sa-sheet-close" onClick={() => setMode({ at: "off" })}>
                Done
              </button>
            </div>
          </div>
        )}
        {mode.at === "tray" && (
          <div className="sa-build-tray-wrap">
            <section className="sa-sheet sa-build-tray sa-grocery-tray" aria-label="Furniture and decor">
              <header className="sa-sheet-head sa-build-tray-head">
                <div className="sa-grocery-tray-tabs" role="tablist" aria-label="What to add">
                  {(["working", "decor"] as const).map((group) => (
                    <button
                      key={group}
                      type="button"
                      role="tab"
                      aria-selected={mode.group === group}
                      className={clsx("sa-grocery-tray-tab", mode.group === group && "is-on")}
                      onClick={() => setMode({ at: "tray", group })}
                    >
                      {group === "working" ? "Furniture" : "Decor"}
                    </button>
                  ))}
                </div>
                <button type="button" className="sa-sheet-close" onClick={() => setMode({ at: "arrange" })}>
                  Close
                </button>
              </header>
              <p className="sa-grocery-tray-appeal">
                Ambiance <strong>{ambiance}</strong>: tips up to {Math.round(tipRate(ambiance) * 100)}% of the bill.
              </p>
              <p className="sa-grocery-tray-appeal">
                Seats <strong>{seats.length}</strong>: {guestsFor("lunch", seats.length, venue)} guests at {hours.lunch.label.toLowerCase()},{" "}
                {guestsFor("dinner", seats.length, venue)} at {hours.dinner.label.toLowerCase()}. More guests use more ingredients.
              </p>
              <ul className="sa-build-list">
                {RESTAURANT_ITEM_KINDS.filter((kind) => RESTAURANT_ITEMS[kind].group === mode.group).map((kind) => {
                  const def = RESTAURANT_ITEMS[kind];
                  const have = layout.filter((item) => item.kind === kind).length;
                  const inStorage = stored.filter((item) => item.kind === kind).length;
                  const full = inStorage === 0 && (have >= def.max || (def.role === "chair" && chairsOwned(layout) >= MAX_SEATS));
                  const short = inStorage > 0 || unlimitedGold || gold >= def.gold ? 0 : def.gold - gold;
                  return (
                    <li key={kind} className="sa-build-item sa-grocery-tray-item">
                      <RestaurantPicture name={pictureOf(kind, state?.shift.venue)} />
                      <div className="sa-build-about">
                        <h3>{def.label}</h3>
                        <p>{def.blurb}</p>
                        {def.ambiance > 0 && <p className="sa-grocery-gives">Ambiance +{def.ambiance}</p>}
                        {inStorage > 0 ? (
                          <p className="sa-build-stored">{inStorage === 1 ? "One in storage" : `${inStorage} in storage`}: free to put down.</p>
                        ) : (
                          <p className="sa-build-cost">
                            <span className={clsx(short > 0 && "is-short")}>
                              <StackAcresPixelIcon name="coin" />
                              {def.gold.toLocaleString()}
                            </span>
                            <span className="sa-grocery-have">
                              {have} of {def.max}
                            </span>
                          </p>
                        )}
                      </div>
                      <button type="button" className="sa-cta" disabled={full || short > 0} onClick={() => choose(kind)}>
                        {inStorage > 0 ? "Place" : full ? "No room" : short > 0 ? `Need ${short.toLocaleString()}` : "Buy"}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </section>
          </div>
        )}
        {mode.at === "placing" && (
          <div className="sa-build-bar" role="toolbar" aria-label={`Placing the ${RESTAURANT_ITEMS[mode.placing.kind].label}`}>
            <p className={clsx("sa-build-say", (notice ?? problem) && "is-problem")}>
              {notice ??
                problem ??
                (mode.placing.id === null
                  ? `Tap to move it. ✓ buys it for ${RESTAURANT_ITEMS[mode.placing.kind].gold.toLocaleString()} Gold.`
                  : "Tap to move it. ✓ puts it here.")}
            </p>
            <div className="sa-build-keys">
              <button type="button" className="sa-cta" disabled={problem !== null} onClick={confirm} aria-label="Put it here">
                ✓
              </button>
              {mode.placing.id !== null && !mode.placing.stored && (
                <button type="button" className="sa-sheet-close" onClick={putAway}>
                  Store
                </button>
              )}
              <button type="button" className="sa-sheet-close" onClick={() => setMode({ at: "arrange" })} aria-label="Cancel">
                ✕
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  /** One step back: out of placing to arranging, then out. */
  const cancel = () => setMode((now) => (now.at === "tray" || now.at === "placing" ? { at: "arrange" } : { at: "off" }));
  return { layout, buildMode: allowed && mode.at !== "off", ghost: allowed ? ghost : null, onBuildTap, open, controls, cancel };
}
