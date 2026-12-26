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

/** One word under each slot, the way the Smart Action key names its job. */
const SLOT_WORD: Readonly<Record<(typeof QUICK_TOOLS)[number], string>> = { hand: "Hand", hoe: "Hoe", can: "Can", seeds: "Seeds" };
const BAG_WORD: Readonly<Record<string, string>> = { fence: "Fence", sprinkler: "Sprinkler", path: "Path", rod: "Rod" };

/** What the bag slot draws for whatever bag tool is held. */
const BAG_ICON: Readonly<Record<string, SmartIcon>> = { fence: "fence", sprinkler: "sprinkler", path: "cobble", rod: "rod" };

/**
 * The kit drawer, top left, opened from the small button beside the Smart Action key.
 *
 * The Smart Action key picks the tool on its own (lib/stackacres/smart-action.ts); this is for
 * choosing by hand. It lists the slots that have something to do on the square he faces, plus the
 * held one so a pinned tool is never lost, and the bag. The bag (stackacres-bag.tsx) holds the
 * fence, the sprinklers and, by the dock, the rod and bait.
 *
 * Pinned means this is what the key falls back to when nothing fits better. Two slots have a
 * second press: the seed pouch's opens the seed wheel (stackacres-seed-wheel.tsx), and it draws
 * the crop it sows; the hoe's switches it between digging and lifting beds, and the slot says which. The bag slot draws whatever bag tool
 * is pinned, and the satchel when none is.
 */

export interface StackAcresToolbeltProps {
  held: BeltTool;
  onPick: (tool: BeltTool) => void;
  /** The held hoe is switched to lifting beds. */
  hoeLifts: boolean;
  /** A second press on the held hoe: switch between digging and lifting. */
  onToggleHoeLift: () => void;
  /** The crop on the seed wheel, drawn in the pouch slot when there is one. */
  seed: StackAcresCrop | null;
  /** That crop's own icon, so the pouch shows what it sows. */
  seedIcon: PainterName | null;
  /** Seeds of it on hand, shown on the slot so an empty pouch is visible before it is used. */
  seedsHeld: number;
  /** Water left in the can, and how much it holds. */
  water: number;
  waterMax: number;
  onOpenSeeds: () => void;
  /** Which sprinkler the bag has put in hand, for the held-tool name. */
  sprinklerKind: SprinklerKind;
  bagOpen: boolean;
  onToggleBag: () => void;
  /** The slots with something to do on the square he faces. The rest are not drawn. */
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
      {/* The Hand stays listed for a mouse, whose clicks use whichever tool is held: it is the way back to smart clicking. */}
      {QUICK_TOOLS.filter((tool) => live.has(tool) || held === tool || tool === "hand").map((tool) => {
        const def = BELT_TOOL_DEFS[tool];
        const isHeld = held === tool;
        const pouch = tool === "seeds";
        const lifting = tool === "hoe" && isHeld && hoeLifts;
        // The little number in the slot's corner. The pouch draws the crop it
        // sows once one is picked.
        const cropIcon = pouch && seedIcon ? seedIcon : null;
        const count = pouch ? (seed ? seedsHeld : null) : tool === "can" ? water : null;
        const bar = tool === "can";
        const label = pouch && seed ? `Seed pouch: ${seed.replace(/_/g, " ")}` : lifting ? "Hoe, set to lift beds" : def.label;
        return (
          <button
            key={tool}
            type="button"
            role="radio"
            aria-checked={isHeld}
            className={clsx("sa-belt-slot", { "is-held": isHeld, "is-spent": count === 0, "is-lifting": lifting, "is-mouse-only": !isHeld && !live.has(tool) })}
            data-tool={tool}
            aria-label={label}
            title={def.hint}
            onClick={() => {
              // A second press on the pouch is "change the seed", not "put it down".
              if (pouch && isHeld) {
                onOpenSeeds();
                return;
              }
              // A second press on the hoe is "dig or lift", not "put it down".
              if (tool === "hoe" && isHeld) {
                onToggleHoeLift();
                return;
              }
              onPick(tool);
              if (pouch && !seed) onOpenSeeds();
            }}
          >
            <StackAcresMuiIcon name={SLOT_ICON[tool]} />
            {/* The pouch is the pack's seed bag with the crop it sows on its belly. */}
            {cropIcon && <StackAcresIcon name={cropIcon} size={14} className="sa-belt-crop" />}
            {bar && (
              <span
                className="sa-kit-bar"
                role="img"
                aria-label={`${water} of ${waterMax} water`}
                style={{ "--fill": waterMax > 0 ? Math.min(1, water / waterMax) : 0 } as CSSProperties}
              />
            )}
            {!bar && <span className="sa-belt-word">{lifting ? "Lift" : SLOT_WORD[tool]}</span>}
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
