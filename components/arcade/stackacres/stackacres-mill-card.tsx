"use client";

import { X } from "lucide-react";
import { useModalDismiss } from "@/components/use-modal-dismiss";
import { type StackAcresInventory } from "@/lib/stackacres/inventory";
import { machineItemLabel, machineItemSellPrice } from "@/lib/stackacres/machine-items";
import { MACHINE_CATALOGUE, isMachineDone, machineProgress } from "@/lib/stackacres/machines";
import type { MachineView } from "@/lib/stackacres/optimistic-actions";
import { RECIPE_CATALOGUE } from "@/lib/stackacres/recipes";
import type { FlourChoices } from "@/lib/stackacres/flour-choice";
import { FlourDestinations } from "./flour-choices";
import { formatCountdown } from "./sheet-scrim";
import { useServerNow } from "./use-server-now";

import { FeedGrinder } from "./feed-grinder";
import type { ComponentProps } from "react";

export function StackAcresMillCard({
  mill,
  flour,
  inventory,
  isPending,
  onMill,
  onCollect,
  onOpenWorkshop,
  onClose,
}: {
  mill: MachineView;
  flour: FlourChoices;
  inventory: StackAcresInventory;
  isPending: (intent: string) => boolean;
  onMill: ComponentProps<typeof FeedGrinder>["onGrind"];
  onCollect: () => void;
  onOpenWorkshop: () => void;
  onClose: () => void;
}) {
  const { closeButtonRef, onBackdropMouseDown } = useModalDismiss(onClose);
  const now = useServerNow();

  const nowDate = new Date(now);
  const done = isMachineDone(mill, nowDate);
  const running = mill.status === "working" && !done;
  const progress = machineProgress(mill, nowDate);

  return (
    <div className="sa-store-scrim" role="presentation" onMouseDown={onBackdropMouseDown}>
      <section className="sa-store-card" role="dialog" aria-modal="true" aria-label={`The ${MACHINE_CATALOGUE.mill.label}`}>
        <header className="sa-store-head">
          <h2>The {MACHINE_CATALOGUE.mill.label}</h2>
          <button ref={closeButtonRef} type="button" className="sa-store-close" aria-label="Close" onClick={onClose}>
            <X size={16} aria-hidden="true" />
          </button>
        </header>
        <div className="sa-store-panel">
          {done && mill.recipeId ? (
            <button type="button" className="sa-cta" disabled={isPending("work")} onClick={onCollect}>
              Collect {machineItemLabel(RECIPE_CATALOGUE[mill.recipeId].output.item, mill.unitsProcessing)}
            </button>
          ) : running && mill.readyAt ? (
            <>
              <p className="sa-stock-yield">Previous batch · {formatCountdown(Date.parse(mill.readyAt) - now)}</p>
              <span className="sa-contract-bar" aria-hidden="true">
                <span style={{ transform: `scaleX(${progress ?? 0})` }} />
              </span>
            </>
          ) : (
            <FeedGrinder inventory={inventory} isPending={isPending} onGrind={onMill} />
          )}

          {flour.held > 0 && (
            <>
              <FlourDestinations choices={flour} />
              <p className="sa-stock-terms">
                The Grain Elevator pays {machineItemSellPrice("flour")} Gold per Flour. The General Store pays {machineItemSellPrice("bread")} Gold per Bread.
              </p>
            </>
          )}

          <button type="button" className="sa-cta is-ghost" onClick={onOpenWorkshop}>
            Open the Workshop
          </button>
        </div>
      </section>
    </div>
  );
}
