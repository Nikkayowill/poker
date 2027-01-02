"use client";

import { useState } from "react";
import { RotateCw } from "lucide-react";
import { inventoryQuantity, type StackAcresInventory } from "@/lib/stackacres/inventory";
import { machineItemIcon, machineItemLabel } from "@/lib/stackacres/machine-items";
import { recipeWorthLine } from "@/lib/stackacres/recipe-uses";
import { batchesAvailable, RECIPE_CATALOGUE } from "@/lib/stackacres/recipes";
import type { PainterName } from "./stackacres-art";
import { StackAcresIcon } from "./stackacres-icon";
import type { WorkshopActionResult } from "./workshop-action-result";
import styles from "./feed-grinder.module.css";

const recipes = ["flour", "cattle_feed"] as const;
type Grind = typeof recipes[number];
type Load = { recipe: Grind; batches: number; step: number };

export function FeedGrinder({ inventory, isPending, onGrind }: {
  inventory: StackAcresInventory;
  isPending: (intent: string) => boolean;
  onGrind: (recipe: Grind, batches: number) => Promise<WorkshopActionResult>;
}) {
  const [load, setLoad] = useState<Load | null>(null);
  const [message, setMessage] = useState("");
  const [saving, setSaving] = useState(false);
  const busy = saving || recipes.some((recipe) => isPending(`process:${recipe}`));

  async function turn(current: Load) {
    if (busy) return;
    if (current.step < 3) {
      setLoad({ ...current, step: current.step + 1 });
      return;
    }
    setSaving(true);
    try {
      const result = await onGrind(current.recipe, current.batches);
      const made = result.ok && result.processed?.produced;
      setMessage(!result.ok ? result.message : made ? `Made ${machineItemLabel(made.item, made.quantity)}.` : "Check your goods.");
    } catch {
      setMessage("Couldn’t confirm the batch. Check your goods.");
    } finally {
      setSaving(false);
      setLoad(null);
    }
  }

  if (load) {
    const { inputs: [input], output } = RECIPE_CATALOGUE[load.recipe];
    return (
      <div className={styles.game}>
        <div className={styles.wheel}>
          <span className={styles.arm} style={{ transform: `rotate(${load.step * 90}deg)` }} />
          <StackAcresIcon name={machineItemIcon(output.item) as PainterName} size={28} />
          <button type="button" className={styles.handle} data-step={load.step}
            aria-label={`Turn the crank, step ${load.step + 1} of 4`}
            disabled={busy} onClick={() => void turn(load)} autoFocus>
            <RotateCw size={22} aria-hidden="true" />
          </button>
        </div>
        <div className={styles.instructions}>
          <strong>{machineItemLabel(input.item, input.quantity * load.batches)} → {machineItemLabel(output.item, output.quantity * load.batches)}</strong>
          <span aria-live="polite">{saving ? "Saving…" : `Tap the gold handle · ${load.step + 1} of 4`}</span>
          <small>Grain goes in on the last tap.</small>
          <button type="button" className="sa-cta is-ghost" disabled={busy} onClick={() => setLoad(null)}>Cancel</button>
        </div>
      </div>
    );
  }

  return (
    <div className={styles.menu}>
      {message && <strong role="status">{message}</strong>}
      {recipes.map((recipe) => {
        const { inputs: [input], output } = RECIPE_CATALOGUE[recipe];
        const held = inventoryQuantity(inventory, input.item);
        const max = batchesAvailable(recipe, (item) => inventoryQuantity(inventory, item));
        const grain = input.item === "corn" ? "Corn" : "Wheat";
        return (
          <div key={recipe} className={styles.choice}>
            <strong>
              <StackAcresIcon name={machineItemIcon(input.item) as PainterName} size={24} />
              {machineItemLabel(input.item, input.quantity)} → {machineItemLabel(output.item, output.quantity)}
            </strong>
            <span>{machineItemLabel(input.item, held)} in stock</span>
            <small>{recipeWorthLine(recipe)}</small>
            {max === 0 ? (
              <span>Need {input.quantity - held} more {grain}. Cora sells {grain} seed in town.</span>
            ) : (
              <div className={styles.actions}>
                {(max === 1 ? [1] : [1, max]).map((batches) => (
                  <button type="button" key={batches} className="sa-cta" disabled={busy}
                    onClick={() => { setMessage(""); setLoad({ recipe, batches, step: 0 }); }}>
                    {batches === 1 ? "Grind" : "Max"} · {machineItemLabel(output.item, output.quantity * batches)}
                  </button>
                ))}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
