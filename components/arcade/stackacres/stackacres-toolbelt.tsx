"use client";

import clsx from "clsx";
import { BELT_TOOL_DEFS, QUICK_TOOLS, isBagTool, type BeltTool } from "@/lib/stackacres/toolbelt";
import type { StackAcresCrop } from "@/lib/stackacres/catalogue";
import { SPRINKLER_DEFS, type SprinklerKind } from "@/lib/stackacres/sprinklers";
import type { PainterName } from "./stackacres-art";
import { StackAcresIcon } from "./stackacres-icon";
import { StackAcresPixelIcon, type PixelIconName } from "./stackacres-pixel-icon";

const SLOT_ICON: Readonly<Record<(typeof QUICK_TOOLS)[number], PixelIconName>> = {
  hand: "hand",
  hoe: "hoe",
  can: "can",
  seeds: "pouch",
};

/**
 * The tool belt, top left: hand, hoe, watering can, seed pouch, and the bag.
 *
 * Four slots for what is used all day, and one more that opens the bag
 * (stackacres-bag.tsx) for the fence, the sprinklers and, by the dock, the rod and bait. It used to
 * be every tool in a column, which was a lot of small pictures to tell apart.
 *
 * One tool is always held, and what it holds decides what the Use key and a tap on a square do.
 * The held tool's name is written beside its slot so nobody has to read the picture. The seed pouch
 * is the one slot with a second press: tapping it while it is held opens the seed wheel
 * (stackacres-seed-wheel.tsx), and it draws the crop it sows rather than a generic pouch. The bag
 * slot draws whatever bag tool is held, and the satchel when none is.
 */

export interface StackAcresToolbeltProps {
  held: BeltTool;
  onPick: (tool: BeltTool) => void;
  /** The crop on the seed wheel, drawn in the pouch slot when there is one. */
  seed: StackAcresCrop | null;
  /** That crop's own icon, so the pouch shows what it sows. */
  seedIcon: PainterName | null;
  /** Seeds of it on hand, shown on the slot so an empty pouch is visible before it is used. */
  seedsHeld: number;
  /** Water left in the can. */
  water: number;
  onOpenSeeds: () => void;
  /** Which sprinkler the bag has put in hand, for the held-tool name. */
  sprinklerKind: SprinklerKind;
  bagOpen: boolean;
  onToggleBag: () => void;
  /** A panel is open beside the belt, so the held tool's name steps aside. */
  panelOpen: boolean;
}

export function StackAcresToolbelt({
  held,
  onPick,
  seed,
  seedIcon,
  seedsHeld,
  water,
  onOpenSeeds,
  sprinklerKind,
  bagOpen,
  onToggleBag,
  panelOpen,
}: StackAcresToolbeltProps) {
  const heldName = held === "sprinkler" ? SPRINKLER_DEFS[sprinklerKind].label : BELT_TOOL_DEFS[held].label;
  const bagHeld = isBagTool(held);
  return (
    <div className="sa-toolbelt" data-tour="sa-tool-belt" role="radiogroup" aria-label="Tool belt">
      {QUICK_TOOLS.map((tool) => {
        const def = BELT_TOOL_DEFS[tool];
        const isHeld = held === tool;
        const pouch = tool === "seeds";
        // The little number in the slot's corner. The pouch draws the crop it
        // sows once one is picked.
        const cropIcon = pouch && seedIcon ? seedIcon : null;
        const count = pouch ? (seed ? seedsHeld : null) : tool === "can" ? water : null;
        const label = pouch && seed ? `Seed pouch: ${seed.replace(/_/g, " ")}` : def.label;
        return (
          <button
            key={tool}
            type="button"
            role="radio"
            aria-checked={isHeld}
            className={clsx("sa-belt-slot", { "is-held": isHeld, "is-spent": count === 0 })}
            aria-label={label}
            title={def.hint}
            onClick={() => {
              // A second press on the pouch is "change the seed", not "put it down".
              if (pouch && isHeld) {
                onOpenSeeds();
                return;
              }
              onPick(tool);
              if (pouch && !seed) onOpenSeeds();
            }}
          >
            {cropIcon ? <StackAcresIcon name={cropIcon} size={24} variant="seed" /> : <StackAcresPixelIcon name={SLOT_ICON[tool]} />}
            {count !== null && <span className="sa-belt-count">{count}</span>}
            {isHeld && !panelOpen && <span className="sa-belt-name">{heldName}</span>}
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
        {held === "rod" ? (
          <StackAcresIcon name="ico-rod" size={24} />
        ) : (
          <StackAcresPixelIcon name={held === "fence" ? "fence" : held === "sprinkler" ? "sprinkler" : held === "path" ? "cobble" : "bag"} />
        )}
        {bagHeld && !panelOpen && <span className="sa-belt-name">{heldName}</span>}
      </button>
    </div>
  );
}
