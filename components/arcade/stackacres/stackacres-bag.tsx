"use client";

import { Lunch, type LunchProps } from "./lunch";

import clsx from "clsx";
import { Flame } from "lucide-react";
import { useEffect, useRef } from "react";
import { PATH_STONE_COST } from "@/lib/stackacres/cobblestone";
import { FENCE_WOOD_COST } from "@/lib/stackacres/fences";
import { SPRINKLER_DEFS, SPRINKLER_KINDS, type SprinklerKind } from "@/lib/stackacres/sprinklers";
import { BELT_TOOL_DEFS, WATER_TOOLS, type BeltTool, type FishingGear } from "@/lib/stackacres/toolbelt";
import { StackAcresIcon } from "./stackacres-icon";
import { StackAcresMuiIcon } from "./stackacres-mui-icon";
import { useEscape } from "./use-escape";

interface StackAcresBagProps {
  lunch?: LunchProps;
  onSetUpFire: () => void;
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
  return [wood > 0 ? `${wood} Wood` : "", stone > 0 ? `${stone} Stone` : ""].filter(Boolean).join(" + ");
}

export function StackAcresBag({
  lunch,
  onSetUpFire,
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
  const bagRef = useRef<HTMLDivElement>(null);
  const usingBait = baitOn && baitHeld > 0;

  useEffect(() => {
    const bag = bagRef.current;
    // Bait is a separate switch and can be on while a different tool is held.
    const target = bag?.querySelector<HTMLButtonElement>("button[data-packed-meal]:enabled")
      ?? bag?.querySelector<HTMLButtonElement>('[aria-pressed="true"]')
      ?? bag?.querySelector<HTMLButtonElement>(".sa-bag-row:enabled")
      ?? bag?.querySelector<HTMLButtonElement>(".sa-bag-close");
    target?.focus({ preventScroll: true });
    if (target?.matches('[aria-pressed="true"], [data-packed-meal]')) target.scrollIntoView({ block: "nearest" });
  }, []);
  useEscape(onClose);

  return (
    <div ref={bagRef} className="sa-bag sa-bag-tools" role="group" aria-label="Bag">
      <button type="button" className="sa-bag-close" aria-label="Close" onClick={onClose}>
        ×
      </button>
      <div className="sa-bag-list">
        {lunch && (
          <div className="sa-bag-section">
            <strong className="sa-bag-heading">Food</strong>
            <Lunch {...lunch} />
            {onHomestead && (
              <button type="button" className="sa-bag-row" onClick={onSetUpFire}>
                <Flame size={26} fill="#ee862e" strokeWidth={1.6} aria-hidden="true" />
                <span className="sa-bag-text">
                  <strong>Set up campfire · Free</strong>
                  <span>Tap the fire to cook fish or snacks.</span>
                </span>
              </button>
            )}
          </div>
        )}
        {nearWater && (
          <div className="sa-bag-section" role="group" aria-label="Fishing">
            <strong className="sa-bag-heading">Fishing</strong>
            {WATER_TOOLS.map((gear) => (
              <button
                key={gear}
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
              className={clsx("sa-bag-row", { "is-held": usingBait })}
              role="switch"
              aria-checked={usingBait}
              disabled={baitHeld === 0}
              onClick={onToggleBait}
            >
              <StackAcresIcon name="ico-radish" size={24} />
              <span className="sa-bag-text">
                <strong>Radish bait ×{baitHeld} <b aria-hidden="true">{usingBait ? "On" : "Off"}</b></strong>
                <span>{baitHeld > 0 ? "Better odds of rare fish" : "Grow radishes for bait."}</span>
              </span>
            </button>
          </div>
        )}
        {(canBuild || onHomestead) && (
          <div className="sa-bag-section" role="group" aria-label="Building">
            <strong className="sa-bag-heading">Building</strong>
            {canBuild && (
              <button type="button" className="sa-bag-row sa-bag-action" onClick={onOpenBuild}>
                <StackAcresMuiIcon name="build" />
                <span className="sa-bag-text">
                  <strong>Build &amp; arrange</strong>
                  <span>Place or move buildings, trees and yard pieces.</span>
                </span>
              </button>
            )}
            {onHomestead && (
              <>
                <button
                  type="button"
                  className={clsx("sa-bag-row", { "is-held": held === "fence" })}
                  aria-pressed={held === "fence"}
                  title={BELT_TOOL_DEFS.fence.hint}
                  onClick={onPickFence}
                >
                  <StackAcresMuiIcon name="fence" />
                  <span className="sa-bag-text">
                    <strong>Fence</strong>
                    <span>{FENCE_WOOD_COST} Wood per piece</span>
                  </span>
                </button>
                <button
                  type="button"
                  className={clsx("sa-bag-row", { "is-held": held === "path" })}
                  aria-pressed={held === "path"}
                  title={BELT_TOOL_DEFS.path.hint}
                  onClick={onPickPath}
                >
                  <StackAcresMuiIcon name="cobble" />
                  <span className="sa-bag-text">
                    <strong>Paths and floors</strong>
                    <span>{PATH_STONE_COST} Stone per cobblestone tile</span>
                  </span>
                </button>
              </>
            )}
          </div>
        )}
        {onHomestead && (
          <div className="sa-bag-section" role="group" aria-label="Watering">
            <strong className="sa-bag-heading">Watering</strong>
            {SPRINKLER_KINDS.map((kind) => {
              const def = SPRINKLER_DEFS[kind];
              const on = held === "sprinkler" && sprinklerKind === kind;
              return (
                <button
                  key={kind}
                  type="button"
                  className={clsx("sa-bag-row", { "is-held": on })}
                  aria-pressed={on}
                  title={def.blurb}
                  onClick={() => onPickSprinkler(kind)}
                >
                  <StackAcresMuiIcon name="sprinkler" />
                  <span className="sa-bag-text">
                    <strong>{def.label}</strong>
                    <span>{def.pattern.length} beds · {cost(def.wood, def.stone)}</span>
                  </span>
                </button>
              );
            })}
          </div>
        )}
        {!onHomestead && !canBuild && !nearWater && (
          <p className="sa-bag-empty">Stand near water for fishing gear. Use fences, sprinklers and paths on the Homestead.</p>
        )}
      </div>
    </div>
  );
}
