"use client";

import clsx from "clsx";
import type { CSSProperties } from "react";
import { BELT_TOOL_DEFS, QUICK_TOOLS, isBagTool, type BeltTool } from "@/lib/stackacres/toolbelt";
import type { StackAcresCrop } from "@/lib/stackacres/catalogue";
import { SPRINKLER_DEFS, type SprinklerKind } from "@/lib/stackacres/sprinklers";
import type { PainterName } from "./stackacres-art";
import { StackAcresIcon } from "./stackacres-icon";
import { StackAcresMuiIcon } from "./stackacres-mui-icon";
import type { SmartIcon } from "@/lib/stackacres/smart-action";

const SLOT_ICON: Readonly<Record<(typeof QUICK_TOOLS)[number], SmartIcon>> = {
  hand: "hand",
  hoe: "hoe",
  can: "can",
  seeds: "pouch",
};

const SLOT_WORD: Readonly<Record<(typeof QUICK_TOOLS)[number], string>> = { hand: "Hand", hoe: "Hoe", can: "Can", seeds: "Seeds" };
const BAG_WORD: Readonly<Record<string, string>> = { fence: "Fence", sprinkler: "Sprinkler", path: "Path", rod: "Rod", net: "Net" };

const BAG_ICON: Readonly<Record<string, SmartIcon>> = { fence: "fence", sprinkler: "sprinkler", path: "cobble", rod: "rod", net: "net" };

interface StackAcresToolbeltProps {
  held: BeltTool;
  onPick: (tool: BeltTool) => void;
  hoeLifts: boolean;
  onToggleHoeLift: () => void;
  seed: StackAcresCrop | null;
  seedIcon: PainterName | null;
  seedsHeld: number;
  water: number;
  waterMax: number;
  onOpenSeeds: () => void;
  sprinklerKind: SprinklerKind;
  bagOpen: boolean;
  onToggleBag: () => void;
  live: ReadonlySet<BeltTool>;
}

export function StackAcresToolbelt({
  held,
  onPick,
  hoeLifts,
  onToggleHoeLift,
  seed,
  seedIcon,
  seedsHeld,
  water,
  waterMax,
  onOpenSeeds,
  sprinklerKind,
  bagOpen,
  onToggleBag,
  live,
}: StackAcresToolbeltProps) {
  const heldName = held === "sprinkler" ? SPRINKLER_DEFS[sprinklerKind].label : BELT_TOOL_DEFS[held].label;
  const bagHeld = isBagTool(held);
  return (
    <div className="sa-toolbelt" role="radiogroup" aria-label="Tool belt">
      {QUICK_TOOLS.filter((tool) => live.has(tool) || held === tool || tool === "hand" || tool === "seeds").map((tool) => {
        const def = BELT_TOOL_DEFS[tool];
        const isHeld = held === tool;
        const pouch = tool === "seeds";
        const lifting = tool === "hoe" && isHeld && hoeLifts;
        const cropIcon = pouch && seedIcon ? seedIcon : null;
        const count = pouch ? seedsHeld : tool === "can" ? water : null;
        const bar = tool === "can";
        const label = pouch ? (seed ? `Seed pouch: ${seedsHeld} ${seed.replace(/_/g, " ")} seeds` : "Seed pouch: empty") : lifting ? "Hoe, set to lift beds" : def.label;
        return (
          <button
            key={tool}
            type="button"
            role="radio"
            aria-checked={isHeld}
            className={clsx("sa-belt-slot", { "is-held": isHeld, "is-spent": count === 0, "is-lifting": lifting, "is-mouse-only": !pouch && !isHeld && !live.has(tool) })}
            data-tool={tool}
            aria-label={label}
            title={def.hint}
            onClick={() => {
              if (pouch && isHeld) {
                onOpenSeeds();
                return;
              }
              if (tool === "hoe" && isHeld) {
                onToggleHoeLift();
                return;
              }
              onPick(tool);
              if (pouch && !seed) onOpenSeeds();
            }}
          >
            <StackAcresMuiIcon name={SLOT_ICON[tool]} />
            {cropIcon && <StackAcresIcon name={cropIcon} size={14} className="sa-belt-crop" />}
            {bar && (
              <span
                className="sa-kit-bar"
                role="img"
                aria-label={`${water} of ${waterMax} water`}
                style={{ "--fill": waterMax > 0 ? Math.min(1, water / waterMax) : 0 } as CSSProperties}
              />
            )}
            {!bar && <span className="sa-belt-word">{lifting ? "Lift" : pouch && !seedsHeld ? "Empty" : SLOT_WORD[tool]}</span>}
            {count !== null && !bar && <span className="sa-belt-count">{count}</span>}
          </button>
        );
      })}
      <button
        type="button"
        className={clsx("sa-belt-slot sa-belt-bag", { "is-held": bagHeld || bagOpen })}
        aria-label={bagHeld ? `Bag, holding ${heldName}` : "Bag"}
        aria-haspopup="true"
        aria-expanded={bagOpen}
        title="Fence, sprinklers, cobblestone and the rest."
        onClick={onToggleBag}
      >
        <StackAcresMuiIcon name={BAG_ICON[held] ?? "bag"} />
        <span className="sa-belt-word">{BAG_WORD[held] ?? "Bag"}</span>
      </button>
    </div>
  );
}
