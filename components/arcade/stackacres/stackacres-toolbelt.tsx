"use client";

import clsx from "clsx";
import type { CSSProperties } from "react";
import { BELT_TOOL_DEFS, BELT_TOOLS, QUICK_TOOLS, WATER_TOOLS, isBagTool, isHomesteadTool, type BeltTool } from "@/lib/stackacres/toolbelt";
import type { StackAcresCrop } from "@/lib/stackacres/catalogue";
import { SPRINKLER_DEFS, type SprinklerKind } from "@/lib/stackacres/sprinklers";
import type { PainterName } from "./stackacres-art";
import { StackAcresIcon } from "./stackacres-icon";
import { StackAcresMuiIcon } from "./stackacres-mui-icon";
import { useKeyLabel } from "../stackacres-td/use-key-label";
import type { ControlAction } from "@/lib/stackacres-td/keyboard-controls";
import type { SmartIcon } from "@/lib/stackacres/smart-action";

const SLOT_ICON: Record<BeltTool, SmartIcon> = {
  hand: "hand", hoe: "hoe", can: "can", seeds: "pouch", fence: "fence",
  sprinkler: "sprinkler", path: "cobble", rod: "rod", net: "net",
};
const SLOT_WORD: Record<BeltTool, string> = {
  hand: "Hand", hoe: "Hoe", can: "Can", seeds: "Seeds", fence: "Fence",
  sprinkler: "Sprinkler", path: "Path", rod: "Rod", net: "Net",
};

const TOOL_KEYS: Record<BeltTool, ControlAction> = {
  hand: "tool1", hoe: "tool2", can: "tool3", seeds: "tool4",
  fence: "tool5", sprinkler: "tool6", path: "tool7", rod: "tool8", net: "tool9",
};

function Shortcut({ action }: { action: ControlAction }) {
  const key = useKeyLabel(action);
  return key ? <kbd aria-hidden="true">{key}</kbd> : null;
}

interface StackAcresToolbeltProps {
  desktop: boolean;
  homestead: boolean;
  automatic: boolean;
  onSmart: () => void;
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
  desktop,
  homestead,
  automatic,
  onSmart,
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
  const bagHeld = !desktop && isBagTool(held);
  const tools: readonly BeltTool[] = desktop
    ? [...BELT_TOOLS.filter(tool => homestead || !isHomesteadTool(tool)), ...WATER_TOOLS.filter(tool => live.has(tool))]
    : QUICK_TOOLS.filter(tool => live.has(tool) || held === tool || tool === "hand" || tool === "seeds");
  return (
    <div className={clsx("sa-toolbelt", desktop && "is-desktop")} data-tour={desktop ? "sa-kit-key" : undefined} role="radiogroup" aria-label="Tool belt">
      {tools.map((tool) => {
        const def = BELT_TOOL_DEFS[tool];
        const isHeld = held === tool && !automatic;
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
            title={`${def.label} · ${def.hint}`}
            onClick={() => {
              if (pouch && isHeld) {
                onOpenSeeds();
                return;
              }
              if (tool === "hoe" && isHeld) {
                onToggleHoeLift();
                return;
              }
              if (tool === "sprinkler" && isHeld) {
                onToggleBag();
                return;
              }
              onPick(tool);
              if (pouch && !seed) onOpenSeeds();
            }}
          >
            {desktop && <Shortcut action={TOOL_KEYS[tool]} />}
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
      {desktop && (
        <button type="button" role="radio" aria-checked={automatic} aria-label="Smart tools"
          className={clsx("sa-belt-slot", automatic && "is-held")} data-tool="smart"
          title="Automatically dig, plant, water or harvest on the square you use." onClick={onSmart}>
          <StackAcresMuiIcon name="build" />
          <span className="sa-belt-word">Smart</span>
        </button>
      )}
      <button
        type="button"
        className={clsx("sa-belt-slot sa-belt-bag", { "is-held": bagHeld || bagOpen })}
        aria-label={bagHeld ? `Bag, holding ${heldName}` : "Bag"}
        aria-haspopup="true"
        aria-expanded={bagOpen}
        title="Fence, sprinklers, paths and the rest."
        onClick={onToggleBag}
      >
        {desktop && <Shortcut action="kit" />}
        <StackAcresMuiIcon name={bagHeld ? SLOT_ICON[held] : "bag"} />
        <span className="sa-belt-word">{bagHeld ? SLOT_WORD[held] : "Bag"}</span>
      </button>
    </div>
  );
}
