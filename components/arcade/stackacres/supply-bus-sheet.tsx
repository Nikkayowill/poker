"use client";

import { X } from "lucide-react";
import { useModalDismiss } from "@/components/use-modal-dismiss";
import { STACKACRES_HOUR_MS, clockLabel } from "@/lib/stackacres/clock";
import { machineItemIcon, machineItemNoun, machineItemSellPrice, type MachineItemId } from "@/lib/stackacres/machine-items";
import { inventoryQuantity, type StackAcresInventory } from "@/lib/stackacres/inventory";
import { groceryStockBin } from "@/lib/stackacres/grocery-economy";
import { BUS_LEAVES_HOUR, truckPayLine, type StackAcresSupplyBusView } from "@/lib/stackacres/supply-bus";
import { whereToGet } from "@/lib/stackacres/resource-guide";
import type { PainterName } from "./stackacres-art";
import { StackAcresIcon } from "./stackacres-icon";

export function SupplyBusSheet({
  bus,
  location,
  hour,
  isPending,
  onLoad,
  inventory,
  orderFor,
  groceryOwned,
  onShipToGrocery,
  onClose,
}: {
  bus: StackAcresSupplyBusView;
  location: "homestead" | "city";
  hour: number;
  isPending: (intent: string) => boolean;
  onLoad: (item: MachineItemId, quantity: number) => void;
  inventory: StackAcresInventory;
  /** What a good does for the open town order. */
  orderFor: (item: MachineItemId) => string | null;
  groceryOwned: boolean;
  onShipToGrocery: (item: MachineItemId, quantity: number) => void;
  onClose: () => void;
}) {
  const { closeButtonRef, onBackdropMouseDown } = useModalDismiss(onClose);
  const hoursLeft = Math.max(0, BUS_LEAVES_HOUR - hour);
  const minutesLeft = Math.max(1, Math.round((hoursLeft * STACKACRES_HOUR_MS) / 60_000));
  const canLoad = (line: StackAcresSupplyBusView["lines"][number]) => Math.min(line.held, line.need - line.loaded);
  const everything = bus.lines.filter((line) => canLoad(line) > 0);
  const forMarket = (Object.keys(inventory) as MachineItemId[]).filter((item) => groceryStockBin(item) && inventoryQuantity(inventory, item) > 0);
  const manifest = bus.lines.map((line) => ({ item: line.item, quantity: line.need }));
  const pay = truckPayLine({ manifest, loaded: Object.fromEntries(bus.lines.map((line) => [line.item, line.loaded])) });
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
              ? `Loaded and ready. It goes at the end of the day. ${pay}`
              : `Leaves at ${clockLabel(BUS_LEAVES_HOUR)}, in about ${minutesLeft} min. You're paid when it goes, for whatever is on it. ${pay}`}
          </p>
          <div className="sa-stock-cards">
            {bus.lines.map((line) => {
              const room = line.need - line.loaded;
              const load = canLoad(line);
              const onFarm = location === "homestead";
              const order = onFarm && load > 0 ? orderFor(line.item) : null;
              const where = onFarm && line.held < room ? whereToGet(line.item) : null;
              return (
                <div key={line.item} className="sa-stock-card">
                  <h3>
                    <StackAcresIcon name={machineItemIcon(line.item) as PainterName} size={20} />
                    {machineItemNoun(line.item, 2)}
                  </h3>
                  <p className="sa-stock-yield">
                    {room <= 0 ? "Loaded" : `${line.loaded} of ${line.need} loaded`}
                    {room > 0 && ` · you have ${line.held}`}
                    {location === "homestead" && ` · ${machineItemSellPrice(line.item).toLocaleString()} Gold each`}
                  </p>
                  <span className="sa-journal-meter" aria-hidden="true">
                    <span style={{ width: `${Math.min(1, line.loaded / line.need) * 100}%` }} />
                  </span>
                  {where && <p className="sa-stock-terms">{where}</p>}
                  {order && <p className="sa-stock-terms">{order}</p>}
                  {onFarm && room > 0 && (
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
            <section className="sa-panel-section" aria-label="Ship to your Market">
              <p className="sa-sheet-note">{forMarket.length > 0 ? "Or put your own goods on your Market's shelves. They sell over the next days and can't be taken back." : "Nothing in the barn your Market could sell."}</p>
              <div className="sa-stock-cards">
                {forMarket.map((item) => {
                  const quantity = inventoryQuantity(inventory, item);
                  const order = orderFor(item);
                  return <div className="sa-stock-card" key={item}><h3>{machineItemNoun(item, quantity)}</h3>{order && <p className="sa-stock-terms">{order}</p>}<button type="button" className="sa-cta" onClick={() => onShipToGrocery(item, quantity)}>Ship {quantity} to the Market</button></div>;
                })}
              </div>
            </section>
          )}
          {location === "city" && <p className="sa-stock-terms">The next one is loaded on your farm, by the road to the Far Field.</p>}
        </div>
      </section>
    </div>
  );
}
