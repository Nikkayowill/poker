"use client";

import Link from "next/link";
import { useCallback, useState } from "react";
import { X } from "lucide-react";
import { useFarmSite } from "@/components/shell/use-farm-site";
import { useModalDismiss } from "@/components/use-modal-dismiss";
import { STACKCHIPS_ORIGIN } from "@/lib/stackacres/site";
import type { Action } from "@/lib/stackacres/farm-actions";
import { inventoryQuantity, type StackAcresInventory } from "@/lib/stackacres/inventory";
import { machineItemLabel, machineItemNoun, machineItemSellPrice } from "@/lib/stackacres/machine-items";
import {
  LOUNGE_ECONOMY,
  LOUNGE_MEALS,
  LOUNGE_SNACKS,
  LOUNGE_SNACKS_A_DAY,
  LOUNGE_SNACK_ITEMS,
  loungeSnackEnergy,
  type LoungeMeal,
  type LoungeSnack,
  type LoungeView,
} from "@/lib/stackacres/lounge";
import { realWait } from "@/lib/stackacres/restaurant-forecast";
import { serverNow } from "@/lib/stackacres/server-clock";
import type { FarmActionResult } from "./farm-action-result";
import { SwipeToPay } from "./swipe-to-pay";

type LoungeProps = {
  gold: number | null;
  energy: number;
  inventory: StackAcresInventory;
  lounge: LoungeView | null;
  act: (action: Action) => Promise<FarmActionResult>;
  onClose: () => void;
  compact?: boolean;
};

const fmt = (amount: number) => amount.toLocaleString();

/** What the kitchen earns from here, so a day of cheap meals ahead of the cakes is seen before leaving. */
function aheadLine({ ahead, till, stock }: LoungeView): string {
  if (!ahead) {
    if (till.full) return "The till is full, so nobody is being served. Empty it to start serving again.";
    return LOUNGE_MEALS.some((meal) => (stock[meal] ?? 0) > 0)
      ? "The till fills before the next meal goes out. Empty it to keep serving."
      : "The kitchen is empty. Stock a meal to start serving.";
  }
  const wait = realWait(Date.parse(ahead.servedBy) - serverNow());
  const earns = `Leave now and it serves ${fmt(ahead.meals)} more in ${wait}. The till holds ${fmt(ahead.pay)} Gold then.`;
  const left = LOUNGE_MEALS.filter((meal) => ahead.left[meal]).map((meal) => `${fmt(ahead.left[meal]!)} ${machineItemNoun(meal, ahead.left[meal]!)}`);
  return left.length === 0 ? `${earns} After that the food is gone.` : `${earns} That fills it, with ${left.join(", ")} still waiting for the next till.`;
}

export function CityLounge({ gold: wallet, energy, inventory, lounge, act, onClose, compact = false }: LoungeProps) {
  const [cardOpen, setCardOpen] = useState(compact);
  const [notice, setNotice] = useState("The room hums with low conversation.");
  const [busy, setBusy] = useState(false);
  const back = useCallback(() => (cardOpen && !compact ? setCardOpen(false) : onClose()), [cardOpen, compact, onClose]);
  const { closeButtonRef } = useModalDismiss(back);

  async function run(action: Action, done: string) {
    setBusy(true);
    const result = await act(action);
    setBusy(false);
    setNotice(result.ok ? done : result.message);
  }

  const buySnack = (item: LoungeSnack) =>
    run({ action: "buy-lounge-refreshment", item }, `${LOUNGE_SNACKS[item].label} restores ${loungeSnackEnergy(item)} energy.`);
  const buyLounge = () => run({ action: "lounge-buy" }, "The Lounge is yours. Stock the kitchen and it serves while you're away.");
  const stock = (item: LoungeMeal, quantity: number) =>
    run({ action: "lounge-stock", item, quantity }, `${machineItemLabel(item, quantity)} went into the kitchen.`);
  const collect = () => run({ action: "lounge-collect" }, "You emptied the till.");

  const canAfford = (price: number) => wallet !== null && wallet >= price;

  return (
    <div className={`sa-lounge${compact ? " is-compact" : ""}`} role="dialog" aria-modal="true" aria-labelledby="sa-lounge-title">
      <div className="sa-lounge-room">
        <header className="sa-lounge-header">
          <div><p className="sa-lounge-kicker">City · Card Hall</p><h2 id="sa-lounge-title">The Lantern Lounge</h2></div>
          <div className="sa-lounge-wallet">Your Gold <strong>{wallet === null ? "—" : fmt(wallet)}</strong></div>
          <button ref={closeButtonRef} type="button" className="sa-lounge-close" aria-label="Close" onClick={onClose}>
            <X size={18} aria-hidden="true" />
          </button>
        </header>
        <p className="sa-lounge-notice" role="status">{notice}</p>

        <section className="sa-lounge-panel" aria-label="Barkeep refreshments">
          <div>
            <p className="sa-lounge-kicker">Barkeep Marlowe</p>
            <h3>The bar</h3>
            <p className="sa-lounge-muted">{energy >= 100 ? "You're full of energy. Come back for a bite when it runs low." : `Energy: ${energy}/100. A snack lifts it as soon as you pay, up to ${LOUNGE_SNACKS_A_DAY} a real day.`}</p>
          </div>
          <div className="sa-lounge-actions">
            {LOUNGE_SNACK_ITEMS.map((item) => (
              <button type="button" key={item} disabled={busy || energy >= 100 || !canAfford(LOUNGE_SNACKS[item].price)} onClick={() => void buySnack(item)}>
                {LOUNGE_SNACKS[item].label}
                <small>{LOUNGE_SNACKS[item].price} Gold · +{loungeSnackEnergy(item)} energy</small>
              </button>
            ))}
          </div>
        </section>

        {lounge && !lounge.owned && (
          <section className="sa-lounge-panel" aria-label="Buy the Lounge">
            <div>
              <p className="sa-lounge-kicker">For sale</p>
              <h3>The Lantern Lounge</h3>
              <p className="sa-lounge-muted">
                Marlowe will sell you the place. Stock its kitchen with cooked meals and it serves {lounge.servesPerHour} a real hour while you&apos;re away. The takings wait in the till.
                {" "}{LOUNGE_MEALS.map((meal) => `${machineItemNoun(meal, 1)} sells for ${fmt(lounge.prices[meal])} Gold here, ${fmt(machineItemSellPrice(meal))} in town`).join(". ")}.
              </p>
            </div>
            <div className="sa-lounge-actions">
              {canAfford(lounge.price) ? (
                <SwipeToPay label={`Swipe to buy for ${fmt(lounge.price)}`} busy={busy} onConfirm={() => void buyLounge()} />
              ) : (
                <button type="button" disabled>
                  Buy the Lounge
                  <small>{fmt(lounge.price)} Gold</small>
                </button>
              )}
            </div>
          </section>
        )}

        {lounge?.owned && (
          <section className="sa-lounge-panel" aria-label="Lounge kitchen">
            <div>
              <p className="sa-lounge-kicker">Your Lounge</p>
              <h3>The kitchen</h3>
              <p className="sa-lounge-muted">
                It serves {lounge.servesPerHour} meals a real hour from what you stock, in the order listed. Meals can&apos;t be taken back. The till holds {LOUNGE_ECONOMY.tillHoldsHours} real hours of takings.
              </p>
            </div>
            <div className="sa-lounge-till">
              <span>In the till <strong>{fmt(lounge.till.pay)} Gold</strong>{lounge.till.full ? " · full" : ""}</span>
              <button type="button" disabled={busy || lounge.till.pay <= 0} onClick={() => void collect()}>Empty the till</button>
            </div>
            <p className="sa-lounge-muted">{aheadLine(lounge)}</p>
            <ul className="sa-lounge-stock">
              {LOUNGE_MEALS.map((meal) => {
                const inKitchen = lounge.stock[meal] ?? 0;
                const inPack = inventoryQuantity(inventory, meal);
                return (
                  <li key={meal}>
                    <span>
                      {machineItemNoun(meal, 2)}
                      <small>{fmt(lounge.prices[meal])} Gold a serving · {inKitchen} in the kitchen · {inPack} in your pack</small>
                    </span>
                    <button type="button" disabled={busy || inPack < 1} onClick={() => void stock(meal, 1)}>Stock 1</button>
                    <button type="button" disabled={busy || inPack < 2} onClick={() => void stock(meal, inPack)}>Stock all</button>
                  </li>
                );
              })}
            </ul>
          </section>
        )}

        <div className="sa-lounge-foot">
          <button type="button" className="sa-lounge-cards" onClick={() => setCardOpen(true)}>Open the card table</button>
          <button className="sa-lounge-leave" type="button" onClick={onClose}>← Back to the room</button>
        </div>
      </div>
      {cardOpen && <div className="sa-card-modal" role="dialog" aria-modal="true" aria-labelledby="sa-card-title"><div className="sa-card-sheet"><p className="sa-lounge-kicker">StackChips at the Lounge</p><h2 id="sa-card-title">Choose your table</h2><p>Shared Gold: <strong>{wallet === null ? "—" : fmt(wallet)}</strong></p><CardLinks /><button type="button" onClick={() => compact ? onClose() : setCardOpen(false)}>Back to the lounge</button></div></div>}
    </div>
  );
}

/** At the farm's own address the tables are on StackChips, which brings this player along by the flag. */
function CardLinks() {
  const farmSite = useFarmSite();
  if (farmSite) {
    return (
      <div className="sa-card-links">
        <a href={`${STACKCHIPS_ORIGIN}/?from=stackacres-site`}>Texas Hold&apos;em<small>Six-max tables</small></a>
        <a href={`${STACKCHIPS_ORIGIN}/games/heads-up?from=stackacres-site`}>1v1 Duels<small>Challenge a player</small></a>
      </div>
    );
  }
  return (
    <div className="sa-card-links">
      <Link href="/?from=stackacres">Texas Hold&apos;em<small>Six-max tables</small></Link>
      <Link href="/games/heads-up?from=stackacres">1v1 Duels<small>Challenge a player</small></Link>
    </div>
  );
}
