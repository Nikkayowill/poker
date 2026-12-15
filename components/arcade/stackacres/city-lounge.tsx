"use client";

import Link from "next/link";
import { useState } from "react";
import type { Action } from "@/lib/stackacres/farm-actions";
import type { StackAcresInventory } from "@/lib/stackacres/inventory";

type LoungeProps = {
  gold: number | null;
  energy: number;
  inventory: StackAcresInventory;
  act: (action: Action) => Promise<unknown>;
  onClose: () => void;
  compact?: boolean;
};

const FOOD = [
  { item: "bread" as const, label: "Warm bread", price: 8, energy: 20 },
  { item: "stew" as const, label: "Barkeep's stew", price: 18, energy: 50 },
  { item: "cake" as const, label: "Honey cake", price: 24, energy: 25 },
];
const COOKED = ["bread", "stew", "cake", "salad", "biscuits", "pot_pie", "meat_pie", "venison_stew", "coleslaw"] as const;

export function CityLounge({ gold, energy, inventory, act, onClose, compact = false }: LoungeProps) {
  const [cardOpen, setCardOpen] = useState(compact);
  const [notice, setNotice] = useState("The room hums with low conversation.");

  async function enjoy(item: (typeof FOOD)[number]) {
    try {
      await act({ action: "buy-lounge-refreshment", item: item.item });
      await act({ action: "eat", item: item.item });
      setNotice(`${item.label} restores ${item.energy} energy.`);
    } catch {
      setNotice(`Ask the barkeep for ${item.label.toLowerCase()} after cooking some at home.`);
    }
  }

  async function sell(item: (typeof COOKED)[number]) {
    const quantity = inventory[item] ?? 0;
    if (!quantity) {
      setNotice(`You have no ${item.replaceAll("_", " ")} to sell.`);
      return;
    }
    try {
      await act({ action: "sell", buyer: "general-store", item, quantity: 1 });
      setNotice(`The barkeep bought your ${item.replaceAll("_", " ")}.`);
    } catch {
      setNotice("The barkeep couldn't complete that sale.");
    }
  }

  return (
    <div className={`sa-lounge${compact ? " is-compact" : ""}`} role="dialog" aria-modal="true" aria-labelledby="sa-lounge-title">
      <div className="sa-lounge-room">
        <header className="sa-lounge-header">
          <div><p className="sa-lounge-kicker">City · Card Hall</p><h2 id="sa-lounge-title">The Lantern Lounge</h2></div>
          <div className="sa-lounge-wallet">Shared Gold <strong>{gold === null ? "—" : gold.toLocaleString()}</strong></div>
        </header>
        <div className="sa-lounge-art" aria-label="A warm pixel-art lounge with a bar and card table">
          <div className="sa-lounge-lamps"><i /><i /><i /></div>
          <div className="sa-lounge-bar"><span className="sa-lounge-barkeep">●</span><strong>MARLOWE</strong><small>“Pull up a chair.”</small></div>
          <button className="sa-lounge-card-table" type="button" onClick={() => setCardOpen(true)} aria-label="Open StackChips card table">
            <span>♠ ♥</span><strong>STACKCHIPS</strong><small>Tap to play</small>
          </button>
          <div className="sa-lounge-guest sa-lounge-guest-a">●<small>“Nice hand.”</small></div>
          <div className="sa-lounge-guest sa-lounge-guest-b">●<small>“Your turn.”</small></div>
          <div className="sa-lounge-rug" />
        </div>
        <p className="sa-lounge-notice" role="status">{notice}</p>
        <section className="sa-lounge-panel" aria-label="Barkeep refreshments">
          <div><p className="sa-lounge-kicker">Barkeep Marlowe</p><h3>Refreshments & trade</h3><p className="sa-lounge-muted">Energy: {energy}/100 · Cooked goods sell for their normal town price.</p></div>
          <div className="sa-lounge-actions">
            {FOOD.map((item) => <button type="button" key={item.item} onClick={() => void enjoy(item)}>Buy {item.label}<small>{item.price} Gold · +{item.energy} energy</small></button>)}
            {COOKED.map((item) => <button type="button" className="sa-lounge-sell" key={item} onClick={() => void sell(item)}>Sell {item.replaceAll("_", " ")}<small>{inventory[item] ?? 0} in pack</small></button>)}
          </div>
        </section>
        <button className="sa-lounge-leave" type="button" onClick={onClose}>← Return to Town Square</button>
      </div>
      {cardOpen && <div className="sa-card-modal" role="dialog" aria-modal="true" aria-labelledby="sa-card-title"><div className="sa-card-sheet"><p className="sa-lounge-kicker">StackChips at the Lounge</p><h2 id="sa-card-title">Choose your table</h2><p>Shared Gold: <strong>{gold === null ? "—" : gold.toLocaleString()}</strong></p><div className="sa-card-links"><Link href="/?from=stackacres">Texas Hold&apos;em<small>Six-max tables</small></Link><Link href="/games/heads-up?from=stackacres">1v1 Duels<small>Challenge a player</small></Link></div><button type="button" onClick={() => compact ? onClose() : setCardOpen(false)}>Back to the lounge</button></div></div>}
    </div>
  );
}
