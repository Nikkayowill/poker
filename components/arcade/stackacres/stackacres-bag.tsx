"use client";

import clsx from "clsx";
import { useEffect, useRef } from "react";
import { PATH_STONE_COST } from "@/lib/stackacres/cobblestone";
import { FENCE_WOOD_COST } from "@/lib/stackacres/fences";
import { SPRINKLER_DEFS, SPRINKLER_KINDS, type SprinklerKind } from "@/lib/stackacres/sprinklers";
import { BELT_TOOL_DEFS, WATER_TOOLS, type BeltTool, type FishingGear } from "@/lib/stackacres/toolbelt";
import { StackAcresIcon } from "./stackacres-icon";
import { StackAcresMuiIcon } from "./stackacres-mui-icon";

interface StackAcresBagProps {
  held: BeltTool;
  sprinklerKind: SprinklerKind;
  nearWater: boolean;
  baitOn: boolean;
  baitHeld: number;
  canBuild: boolean;
  /** Fences, sprinklers and paths only go down on the Homestead, so the Bag offers them only there. */
  onHomestead: boolean;
  onOpenBuild: () => void;
  onPickFence: () => void;
  onPickSprinkler: (kind: SprinklerKind) => void;
  onPickPath: () => void;
  onPickGear: (gear: FishingGear) => void;
  onToggleBait: () => void;
  onClose: () => void;
}

function cost(wood: number, stone: number): string {
  return [wood > 0 ? `${wood} Wood` : "", stone > 0 ? `${stone} Stone` : ""].filter(Boolean).join(" and ");
}

export function StackAcresBag({
  held,
  sprinklerKind,
  nearWater,
  baitOn,
  baitHeld,
  canBuild,
  onHomestead,
  onOpenBuild,
  onPickFence,
  onPickSprinkler,
  onPickPath,
  onPickGear,
  onToggleBait,
  onClose,
}: StackAcresBagProps) {
  const firstRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    firstRef.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div className="sa-bag" role="group" aria-label="Bag">
      <button type="button" className="sa-bag-close" aria-label="Close" onClick={onClose}>
        ×
      </button>
      {nearWater && (
        <>
          {WATER_TOOLS.map((gear) => (
            <button
              key={gear}
              ref={gear === "rod" ? firstRef : undefined}
              type="button"
              className={clsx("sa-bag-row", { "is-held": held === gear })}
              aria-pressed={held === gear}
              onClick={() => onPickGear(gear)}
            >
              <StackAcresMuiIcon name={gear} />
              <span className="sa-bag-text">
                <strong>{BELT_TOOL_DEFS[gear].label}</strong>
                <span>{BELT_TOOL_DEFS[gear].hint}</span>
              </span>
            </button>
          ))}
          <button
            type="button"
            className={clsx("sa-bag-row", { "is-held": baitOn && baitHeld > 0, "is-spent": baitHeld === 0 })}
            role="switch"
            aria-checked={baitOn && baitHeld > 0}
            title={baitHeld > 0 ? `${baitHeld} left. Brings up rarer fish.` : "Grow Radishes to use as bait."}
            disabled={baitHeld === 0}
            onClick={onToggleBait}
          >
            <StackAcresIcon name="ico-radish" size={24} />
            <span className="sa-bag-text">
              <strong>Radish bait: {baitOn && baitHeld > 0 ? "on" : "off"}</strong>
              <span>{baitHeld > 0 ? `${baitHeld} left. Brings up rarer fish.` : "Grow Radishes to use as bait."}</span>
            </span>
          </button>
        </>
      )}
      {canBuild && (
        <button type="button" ref={nearWater ? undefined : firstRef} className="sa-bag-row sa-bag-action" title="Place a building or move one already on the farm." onClick={onOpenBuild}>
          <StackAcresMuiIcon name="build" />
          <span className="sa-bag-text">
            <strong>Build &amp; arrange</strong>
            <span>Place a building or move one already on the farm.</span>
          </span>
        </button>
      )}
      {onHomestead && (
        <>
          <button
            type="button"
            className={clsx("sa-bag-row", { "is-held": held === "fence" })}
            aria-pressed={held === "fence"}
            title={`${FENCE_WOOD_COST} Wood a piece`}
            onClick={onPickFence}
          >
            <StackAcresMuiIcon name="fence" />
            <span className="sa-bag-text">
              <strong>Fence</strong>
              <span>{FENCE_WOOD_COST} Wood a piece</span>
            </span>
          </button>
          {SPRINKLER_KINDS.map((kind) => {
            const def = SPRINKLER_DEFS[kind];
            const on = held === "sprinkler" && sprinklerKind === kind;
            return (
              <button
                key={kind}
                type="button"
                className={clsx("sa-bag-row", { "is-held": on })}
                aria-pressed={on}
                title={`${def.blurb} ${cost(def.wood, def.stone)}.`}
                onClick={() => onPickSprinkler(kind)}
              >
                <StackAcresMuiIcon name="sprinkler" />
                <span className="sa-bag-text">
                  <strong>{def.label}</strong>
                  <span>{def.blurb} {cost(def.wood, def.stone)}.</span>
                </span>
              </button>
            );
          })}
          <button
            type="button"
            className={clsx("sa-bag-row", { "is-held": held === "path" })}
            aria-pressed={held === "path"}
            title={`Lay a path. ${PATH_STONE_COST} Stone a piece, back when you pick it up.`}
            onClick={onPickPath}
          >
            <StackAcresMuiIcon name="cobble" />
            <span className="sa-bag-text">
              <strong>Cobblestone</strong>
              <span>Lay a path. {PATH_STONE_COST} Stone a piece, back when you pick it up.</span>
            </span>
          </button>
        </>
      )}
      {!onHomestead && !canBuild && !nearWater && (
        <p className="sa-bag-empty">Fences, sprinklers and paths go down on the Homestead.</p>
      )}
    </div>
  );
}
