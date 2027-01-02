"use client";

import { barnComfort } from "@/lib/stackacres/barn";
import { mealsLine } from "@/lib/stackacres/feeding";
import { STORE_TABS, type StoreTab } from "./shop-parts";
import { useState, type ReactNode } from "react";
import { X } from "lucide-react";
import { useModalDismiss } from "@/components/use-modal-dismiss";
import type { FlourChoices } from "@/lib/stackacres/flour-choice";
import { FlourImpact } from "./flour-choices";
import { inventoryQuantity, type StackAcresInventory } from "@/lib/stackacres/inventory";
import {
  machineItemIcon,
  machineItemLabel,
  machineItemNoun,
  machineItemSellPrice,
  type MachineItemId,
} from "@/lib/stackacres/machine-items";
import { TOWN_BUYERS, itemsBoughtBy, type TownBuyerId } from "@/lib/stackacres/town-buyers";
import { cropPayNote, cropSaleGold, type CropSales } from "@/lib/stackacres/crop-pay";
import { stackacresExchangeDay } from "@/lib/stackacres/exchange";
import { marketQuote } from "@/lib/stackacres/regional-supply";
import { isStackAcresCrop, type StackAcresMarketLivestock, type StackAcresStock, stackacresStockNoun } from "@/lib/stackacres/catalogue";
import {
  feederOffers,
  saleBarnPens,
  shipmentGold,
  shippedAnimalLabel,
  type MarketAnimalRow,
  type StackAcresShipment,
} from "@/lib/stackacres/sale-barn";
import { FEED_SHORT, shelfFeedFor } from "@/lib/stackacres/feeding";
import { shiftGuard } from "@/lib/stackacres/shift-guard";
import { irisFirstSale } from "@/lib/stackacres/first-days";
import { goldSound } from "@/lib/audio/stackacres-sfx";
import { STOCK_ICON } from "./stock-icon";
import type { PainterName } from "./stackacres-art";
import { StackAcresIcon } from "./stackacres-icon";
import { StackAcresPixelIcon } from "./stackacres-pixel-icon";
import type { WorkshopActionResult } from "./workshop-action-result";
import { FirstSale } from "./first-sale";
import { ActionNote, type ActionNoteText } from "./action-note";

interface SaleBarnProps {
  units: readonly (MarketAnimalRow & { state: string; away?: unknown })[];
  capacity: Readonly<Partial<Record<StackAcresStock, number>>>;
  hasBarn: boolean;
  straw: number;
  gold: number;
  feed: number;
  inventory: StackAcresInventory;
  onBuyFeeder: (stock: StackAcresMarketLivestock) => Promise<{ ok: true } | { ok: false; message: string }>;
  onShip: () => Promise<{ ok: true; shipped?: StackAcresShipment } | { ok: false; message: string }>;
}

export function TownBuyerSheet({
  market,
  boothSetup,
  buyer,
  soldVegetable,
  firstSale,
  inventory,
  flour,
  orderFor,
  isPending,
  onSell,
  onClose,
  saleBarn,
  renderStock,
  cropSales,
  nowMs,
}: {
  boothSetup?: ReactNode;
  renderStock: (tab: StoreTab) => ReactNode;
  market: { profile: string; day: number };
  /** Crops sold at the counters today, on all of the player's farms. */
  cropSales: CropSales | null;
  nowMs: number;
  buyer: TownBuyerId;
  soldVegetable?: boolean;
  /** Nothing has been sold off this new farm yet. */
  firstSale?: boolean;
  inventory: StackAcresInventory;
  flour: FlourChoices;
  /** What a good does for the open town order. */
  orderFor: (item: MachineItemId) => string | null;
  isPending: (intent: string) => boolean;
  onSell: (buyer: TownBuyerId, item: MachineItemId, quantity: number) => Promise<WorkshopActionResult>;
  onClose: () => void;
  saleBarn?: SaleBarnProps;
}) {
  const { closeButtonRef, onBackdropMouseDown } = useModalDismiss(onClose);
  const [note, setNote] = useState<ActionNoteText | null>(null);
  const [welcome, setWelcome] = useState<{ line: string; gold: number } | null>(null);
  const [shelf, setShelf] = useState<StoreTab | null>(buyer === "general-store" ? "feed" : null);
  const tabs = STORE_TABS.filter(tab => buyer === "sale-barn" ? tab.id === "livestock" : buyer === "general-store" && tab.id !== "livestock");
  const def = TOWN_BUYERS[buyer];
  const takes = itemsBoughtBy(buyer);
  const held = takes.filter((item) => inventoryQuantity(inventory, item) > 0);

  const [guard] = useState(shiftGuard);
  const now = new Date(nowMs);
  const soldToday = cropSales?.day === stackacresExchangeDay(now) ? cropSales.gold : 0;
  const listPrice = (item: MachineItemId) =>
    isStackAcresCrop(item) ? marketQuote(market.profile, item, market.day).price : machineItemSellPrice(item);
  const fetches = (item: MachineItemId, quantity: number) =>
    isStackAcresCrop(item) ? cropSaleGold(listPrice(item), quantity, soldToday) : listPrice(item) * quantity;
  const cropsHeld = held.filter(isStackAcresCrop);
  const payNote = cropsHeld.length === 0 ? null
    : cropPayNote(soldToday, cropsHeld.reduce((sum, item) => sum + listPrice(item) * inventoryQuantity(inventory, item), 0), now);

  const sell = async (item: MachineItemId, quantity: number) => {
    if (guard.settling()) return;
    // Selling the last of something takes its card away and moves the rest up: now, and again if the server refuses.
    const lastOfIt = quantity >= inventoryQuantity(inventory, item);
    if (lastOfIt) guard.moved();
    const result = await onSell(buyer, item, quantity);
    if (lastOfIt) guard.moved();
    if (result.ok && result.sold && firstSale && buyer === "market-booth") {
      setWelcome({ line: irisFirstSale(machineItemNoun(result.sold.item, 2)), gold: result.sold.net });
      goldSound();
    }
    if (!result.ok) setNote({ tone: "refused", text: result.message });
    else if (result.sold)
      setNote({
        tone: "paid",
        text:
          `Sold ${machineItemLabel(result.sold.item, result.sold.quantity)} for ${result.sold.gold.toLocaleString()} Gold.` +
          (result.sold.net < result.sold.gold
            ? ` ${(result.sold.gold - result.sold.net).toLocaleString()} went to land upkeep.`
            : "") +
          (!soldVegetable && buyer === "market-booth" && isStackAcresCrop(result.sold.item)
            ? " Want to supply the town? Ask for an order at the Post Office counter."
            : ""),
      });
  };

  return (
    <div className="sa-store-scrim" role="presentation" onMouseDown={onBackdropMouseDown}>
      <section className="sa-store-card" role="dialog" aria-modal="true" aria-label={def.title}>
        <header className="sa-store-head">
          <h2>{def.title}</h2>
          <button ref={closeButtonRef} type="button" className="sa-store-close" aria-label="Close" onClick={onClose}>
            <X size={16} aria-hidden="true" />
          </button>
        </header>
        {tabs.length > 0 && (
          <div className="sa-store-tabs sa-shop-sections" role="tablist" aria-label={def.title}>
            {saleBarn && <button type="button" role="tab" aria-selected={shelf === null}
              className={shelf === null ? "sa-store-tab sa-store-tab-active" : "sa-store-tab"}
              onClick={() => setShelf(null)}>
              Feeders
            </button>}
            {tabs.map(tab => (
              <button key={tab.id} type="button" role="tab" aria-selected={shelf === tab.id}
                className={shelf === tab.id ? "sa-store-tab sa-store-tab-active" : "sa-store-tab"}
                onClick={() => setShelf(tab.id)}>
                <StackAcresIcon name={tab.icon} size={18} />
                <span>{tab.label}</span>
              </button>
            ))}
          </div>
        )}
        {boothSetup ? <div className="sa-store-panel">{boothSetup}</div> : shelf ? (
          <div key={shelf} className="sa-store-panel" role="tabpanel">{renderStock(shelf)}</div>
        ) : (
          <div className="sa-store-panel" role={tabs.length ? "tabpanel" : undefined}>
            {welcome ? <FirstSale {...welcome} /> : <p className="sa-sheet-note">{def.greeting}</p>}
            <ActionNote note={note} />
            {saleBarn && <SaleBarnPanel {...saleBarn} isPending={isPending} onNote={setNote} />}
            {takes.length > 0 && held.length === 0 && !welcome && (
              <p className="sa-stock-terms">Nothing on hand that {def.place} buys.</p>
            )}
            {payNote && <p className="sa-sheet-note">{payNote}</p>}
            {held.length > 0 && (
              <div className="sa-stock-cards sa-sell-cards">
                {held.map((item) => {
                  const count = inventoryQuantity(inventory, item);
                  // Flour has its own fuller note below.
                  const order = item === "flour" ? null : orderFor(item);
                  return (
                    <div key={item} className="sa-stock-card">
                      <h3>
                        <StackAcresIcon name={machineItemIcon(item) as PainterName} size={20} />
                        {machineItemNoun(item, 2)}
                      </h3>
                      <p className="sa-stock-yield">
                        <span className="sa-store-cost">
                          <StackAcresPixelIcon name="coin" />
                          {fetches(item, 1).toLocaleString()}
                        </span>{" "}
                        each
                      </p>
                      {order && <p className="sa-stock-terms">{order}</p>}
                      {item === "flour" && flour.order && (
                        <div className="sa-stock-terms">
                          Town needs {flour.order.quantity} Flour.
                          <FlourImpact choices={flour} amount={1} action="Sell 1" />
                          {count > 1 && <FlourImpact choices={flour} amount={count} action="Sell all" />}
                        </div>
                      )}
                      <div className="sa-buy-qty-row">
                        <button
                          type="button"
                          className="sa-cta"
                          disabled={isPending(`sell:${item}:1`)}
                          onClick={() => void sell(item, 1)}
                        >
                          Sell 1
                        </button>
                        {count > 1 && (
                          <button
                            type="button"
                            className="sa-cta sa-sell-all"
                            disabled={isPending(`sell:${item}:${count}`)}
                            onClick={() => void sell(item, count)}
                          >
                            <span>Sell all {count}</span>
                            <span className="sa-store-cost">
                              <StackAcresPixelIcon name="coin" />
                              {fetches(item, count).toLocaleString()}
                            </span>
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  );
}

function SaleBarnPanel({
  units,
  capacity,
  hasBarn,
  straw,
  gold,
  feed,
  inventory,
  onBuyFeeder,
  onShip,
  isPending,
  onNote,
}: SaleBarnProps & {
  isPending: (intent: string) => boolean;
  onNote: (note: { tone: "paid" | "refused"; text: string }) => void;
}) {
  const pens = saleBarnPens(units, capacity, hasBarn);
  const ready = pens.flatMap((pen) => pen.ready);
  const growing = pens.reduce((total, pen) => total + pen.owned, 0) - ready.length;

  const ship = async () => {
    const result = await onShip();
    if (!result.ok) {
      onNote({ tone: "refused", text: result.message });
      return;
    }
    const sold = result.shipped;
    onNote({
      tone: "paid",
      text: sold
        ? `Sold ${sold.animals.map(shippedAnimalLabel).join(". ")}. ${sold.gold.toLocaleString()} Gold in all.` +
          (sold.paid < sold.gold ? ` ${(sold.gold - sold.paid).toLocaleString()} went to land upkeep.` : "")
        : "Sold at the sale barn.",
    });
  };

  const buy = async (stock: StackAcresMarketLivestock, label: string) => {
    const result = await onBuyFeeder(stock);
    onNote(
      result.ok
        ? { tone: "paid", text: `Your ${label.toLowerCase()} is on its way home. ${feed + shelfFeedFor(stock, inventory) < 1 ? FEED_SHORT : "Set it down in the yard."}` }
        : { tone: "refused", text: result.message },
    );
  };

  return (
    <>
      {(ready.length > 0 || growing > 0) && <div className="sa-stock-cards">
        <div className="sa-stock-card">
          <h3>Ship to market</h3>
          {ready.length > 0 ? (
            <ul className="sa-sale-barn-list">
              {ready.map((line) => (
                <li key={line.unitId}>{shippedAnimalLabel(line)}</li>
              ))}
            </ul>
          ) : (
            <p className="sa-stock-terms">Nothing is ready yet. Keep them fed and bring them in when they&apos;re grown.</p>
          )}
          {ready.length > 0 && (
            <button type="button" className="sa-cta" disabled={isPending("ship-livestock")} onClick={() => void ship()}>
              Ship to market ({shipmentGold(ready).toLocaleString()} Gold)
            </button>
          )}
        </div>
      </div>}
      <div className="sa-stock-cards">
        {feederOffers().map((offer) => {
          const pen = pens.find((candidate) => candidate.stock === offer.stock);
          const full = pen !== undefined && pen.owned >= pen.cap;
          const short = gold < offer.price;
          return (
            <div key={offer.stock} className="sa-stock-card">
              <h3>
                <StackAcresIcon name={STOCK_ICON[offer.stock]} size={20} />
                {offer.label}
                <span className="sa-store-cost sa-stock-price">
                  <StackAcresPixelIcon name="coin" />
                  {offer.price.toLocaleString()}
                </span>
              </h3>
              <p className="sa-stock-terms">{offer.blurb}</p>
              <p className="sa-stock-terms">{mealsLine(offer.stock, straw, barnComfort(hasBarn))}</p>
              {pen && pen.owned > 0 && (
                <p className="sa-stock-terms">
                  You have {pen.owned} of {pen.cap} {stackacresStockNoun(offer.stock, pen.cap)}.
                </p>
              )}
              <button
                type="button"
                className="sa-cta"
                disabled={full || short || isPending(`stock:${offer.stock}`)}
                onClick={() => void buy(offer.stock, offer.label)}
              >
                {full ? "Pen is full" : short ? "Not enough Gold" : `Buy a ${offer.label.toLowerCase()}`}
              </button>
            </div>
          );
        })}
      </div>
    </>
  );
}
