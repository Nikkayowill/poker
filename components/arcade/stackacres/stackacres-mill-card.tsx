"use client";

import { useEffect, useState } from "react";
import { X } from "lucide-react";
import { useModalDismiss } from "@/components/use-modal-dismiss";
import { serverNow } from "@/lib/stackacres/server-clock";
import { inventoryQuantity, type StackAcresInventory } from "@/lib/stackacres/inventory";
import { machineItemLabel, machineItemSellPrice } from "@/lib/stackacres/machine-items";
import { MACHINE_CATALOGUE, isMachineDone, machineProgress } from "@/lib/stackacres/machines";
import type { MachineView } from "@/lib/stackacres/optimistic-actions";
import { RECIPE_CATALOGUE, batchesAvailable, type RecipeId } from "@/lib/stackacres/recipes";
import type { FlourChoices } from "@/lib/stackacres/flour-choice";
import { FlourDestinations } from "./flour-choices";

const FLOUR: RecipeId = "flour";

function countdown(ms: number): string {
  const totalSeconds = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(totalSeconds / 60)}:${(totalSeconds % 60).toString().padStart(2, "0")}`;
}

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
  onMill: (batches: number) => void;
  onCollect: () => void;
  onOpenWorkshop: () => void;
  onClose: () => void;
}) {
  const { closeButtonRef, onBackdropMouseDown } = useModalDismiss(onClose);
  const [now, setNow] = useState(serverNow);
  useEffect(() => {
    const id = window.setInterval(() => setNow(serverNow()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const def = RECIPE_CATALOGUE[FLOUR];
  const perBatch = def.inputs[0].quantity;
  const wheat = inventoryQuantity(inventory, "wheat");
  const batches = batchesAvailable(FLOUR, (item) => inventoryQuantity(inventory, item));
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
          <p className="sa-sheet-note">
            {perBatch} Wheat → {machineItemLabel("flour", def.output.quantity)} · {Math.round(def.processingMs / 1000)}s per batch · {machineItemLabel("wheat", wheat)} in barn
          </p>

          {done && mill.recipeId ? (
            <button type="button" className="sa-cta" disabled={isPending("work")} onClick={onCollect}>
              Collect {machineItemLabel(RECIPE_CATALOGUE[mill.recipeId].output.item, mill.unitsProcessing)}
            </button>
          ) : running && mill.readyAt ? (
            <>
              <p className="sa-stock-yield">Grinding · {countdown(Date.parse(mill.readyAt) - now)}</p>
              <span className="sa-contract-bar" aria-hidden="true">
                <span style={{ transform: `scaleX(${progress ?? 0})` }} />
              </span>
            </>
          ) : batches > 0 ? (
            <button type="button" className="sa-cta" disabled={isPending(`process:${FLOUR}`)} onClick={() => onMill(batches)}>
              Grind {machineItemLabel("flour", def.output.quantity * batches)}
            </button>
          ) : (
            <p className="sa-stock-terms">
              Need {perBatch - wheat} more Wheat. Grow it on the beds by the house.
            </p>
          )}

          {flour.held > 0 && (
            <>
              <FlourDestinations choices={flour} />
              <p className="sa-stock-terms">
                The Grain Elevator pays {machineItemSellPrice("flour")} Gold per Flour. The General Store pays {machineItemSellPrice("bread")} Gold per Bread.
              </p>
            </>
          )}

          <button type="button" className="sa-cta" onClick={onOpenWorkshop}>
            Open the Workshop
          </button>
        </div>
      </section>
    </div>
  );
}
