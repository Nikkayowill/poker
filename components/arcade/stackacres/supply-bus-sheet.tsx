"use client";

import { X } from "lucide-react";
import { useModalDismiss } from "@/components/use-modal-dismiss";
import { STACKACRES_HOUR_MS, clockLabel } from "@/lib/stackacres/clock";
import { machineItemIcon, machineItemNoun, type MachineItemId } from "@/lib/stackacres/machine-items";
import { inventoryQuantity, type StackAcresInventory } from "@/lib/stackacres/inventory";
import { groceryStockBin } from "@/lib/stackacres/grocery-economy";
import { BUS_BONUS_SHARE, BUS_LEAVES_HOUR, SUPPLY_TRUCK_ECONOMY, type StackAcresSupplyBusView } from "@/lib/stackacres/supply-bus";
import type { PainterName } from "./stackacres-art";
import { StackAcresIcon } from "./stackacres-icon";

/**
 * The supply bus opens at the Homestead loading road or Town Square. Loading
 * belongs to the Homestead; Town Square is the unloading side of the trip.
 */
export function SupplyBusSheet({
  bus,
  location,
  hour,
  isPending,
  onLoad,
  inventory,
  groceryOwned,
  onShipToGrocery,
  onClose,
}: {
  bus: StackAcresSupplyBusView;
  location: "homestead" | "city";
  /** The farm clock's hour, for how long is left. */
  hour: number;
  isPending: (intent: string) => boolean;
  onLoad: (item: MachineItemId, quantity: number) => void;
  inventory: StackAcresInventory;
  groceryOwned: boolean;
  onShipToGrocery: (item: MachineItemId, quantity: number) => void;
  onClose: () => void;
}) {
  const { closeButtonRef, onBackdropMouseDown } = useModalDismiss(onClose);
  const hoursLeft = Math.max(0, BUS_LEAVES_HOUR - hour);
  const minutesLeft = Math.max(1, Math.round((hoursLeft * STACKACRES_HOUR_MS) / 60_000));
  const canLoad = (line: StackAcresSupplyBusView["lines"][number]) => Math.min(line.held, line.need - line.loaded);
  const everything = bus.lines.filter((line) => canLoad(line) > 0);
  return (
    <div className="sa-store-scrim" role="presentation" onMouseDown={onBackdropMouseDown}>
      <section className="sa-store-card" role="dialog" aria-modal="true" aria-label="The supply bus">
        <header className="sa-store-head">
          <h2>{location === "homestead" ? "Load the town truck" : "Town delivery"}</h2>
          <button ref={closeButtonRef} type="button" className="sa-store-close" aria-label="Close" onClick={onClose}>
            <X size={16} aria-hidden="true" />
          </button>
        </header>
        <div className="sa-store-panel">
          <p className="sa-sheet-note">
            {location === "city"
              ? "The truck has reached Town Square. Its farm goods are being unloaded for the town."
              : bus.full
              ? "Loaded and ready. It goes at the end of the day, and the town's shelves stay full."
              : `Leaves at ${clockLabel(BUS_LEAVES_HOUR)}, in about ${minutesLeft} min. Fill it and the town pays a quarter extra. Send it short and the shelves run bare.`}
          </p>
          <div className="sa-stock-cards">
            {bus.lines.map((line) => {
              const room = line.need - line.loaded;
              const load = canLoad(line);
              return (
                <div key={line.item} className="sa-stock-card">
                  <h3>
                    <StackAcresIcon name={machineItemIcon(line.item) as PainterName} size={20} />
                    {machineItemNoun(line.item, 2)}
                  </h3>
                  <p className="sa-stock-yield">
                    {room <= 0 ? "Loaded" : `${line.loaded} of ${line.need} loaded`}
                    {room > 0 && ` · you have ${line.held}`}
                  </p>
                  <span className="sa-journal-meter" aria-hidden="true">
                    <span style={{ width: `${Math.min(1, line.loaded / line.need) * 100}%` }} />
                  </span>
                  {location === "homestead" && room > 0 && (
                    <div className="sa-buy-qty-row">
                      <button type="button" className="sa-cta" disabled={load <= 0 || isPending(`load-supply-bus:${line.item}:${load}`)} onClick={() => onLoad(line.item, load)}>
                        {load > 0 ? `Load ${load}` : "None in the barn"}
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
          {location === "homestead" && everything.length > 1 && (
            <div className="sa-buy-qty-row">
              <button
                type="button"
                className="sa-cta"
                onClick={() => {
                  for (const line of everything) onLoad(line.item, canLoad(line));
                }}
              >
                Load everything
              </button>
            </div>
          )}
          {location === "homestead" && groceryOwned && (
            <section className="sa-panel-section" aria-label="Ship to Grocery Store">
              <p className="sa-sheet-note">Ship eligible farm goods directly to your Grocery Store.</p>
              <div className="sa-stock-cards">
                {(Object.keys(inventory) as MachineItemId[]).filter((item) => groceryStockBin(item) && inventoryQuantity(inventory, item) > 0).map((item) => {
                  const quantity = inventoryQuantity(inventory, item);
                  return <div className="sa-stock-card" key={item}><h3>{machineItemNoun(item, quantity)}</h3><button type="button" className="sa-cta" onClick={() => onShipToGrocery(item, quantity)}>Ship {quantity} to Grocery</button></div>;
                })}
              </div>
            </section>
          )}
          <p className="sa-stock-terms">
            {location === "homestead"
              ? <>Load Farm Resources from the barn at no Gold cost. The truck pays shared StackChips Gold when it unloads: ordinary value for a short load, plus {Math.round(BUS_BONUS_SHARE * 100)}% and Influence for a full load.</>
              : "The town receives the goods here. Return to the Homestead loading road for the next truck."}
          </p>
          {location === "homestead" && (
            <p className="sa-sheet-note">
              Gold buys farm investments such as land, seeds, animals and machines. This delivery only consumes Farm Resources: crops, animal goods, wood, stone and processed goods.
              <span className="sr-only"> Loading costs {SUPPLY_TRUCK_ECONOMY.loadGoldCost} Gold.</span>
            </p>
          )}
        </div>
      </section>
    </div>
  );
}
