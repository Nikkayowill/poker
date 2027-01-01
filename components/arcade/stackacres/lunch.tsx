"use client";

import { useState } from "react";
import { useEscape } from "./use-escape";
import { Flame, Sandwich, X } from "lucide-react";
import { ENERGY_MAX, FOOD_ITEMS, isFoodItem } from "@/lib/stackacres/energy";
import { FISH_SPECIES, isFishSpecies } from "@/lib/stackacres/fishing";
import type { StackAcresInventory } from "@/lib/stackacres/inventory";
import { SNACKS, SNACK_LABEL, GRILL_CHOICES, LUNCH_CAPACITY, LUNCH_ENERGY, type LunchAction, type LunchItem } from "@/lib/stackacres/lunch";
import { MACHINE_ITEM_CATALOGUE } from "@/lib/stackacres/machine-items";

export interface LunchProps {
  meals: LunchItem[] | null;
  energy: number;
  busy: boolean;
  inventory: StackAcresInventory;
  ask: (action: LunchAction) => void;
}

export function Lunch({ meals, energy, busy, inventory, ask, stove = false, fireId }: LunchProps & { stove?: boolean; fireId?: string }) {
  const [choice, setChoice] = useState("");
  const [food, setFood] = useState("");
  const bread = inventory.bread ?? 0;
  const meat = inventory.meat ?? 0;
  const available = (item: typeof GRILL_CHOICES[number]) => {
    if (isFishSpecies(item)) return !!inventory[item];
    if (item === "bread_bites") return bread > 0;
    if (item === "seared_meat") return meat > 0;
    return bread > 0 && meat > 0;
  };
  const selected = GRILL_CHOICES.find(item => item === choice && available(item));
  const ingredients = { bread_bites: "1 Bread", seared_meat: "1 Meat", meat_sandwich: "1 Meat + 1 Bread" };
  const dish = isFoodItem(food) && inventory[food] ? food : null;
  const full = energy >= ENERGY_MAX;
  const space = meals && meals.length < LUNCH_CAPACITY;
  return (
    <div className="sa-lunch">
      {(stove || fireId) && (
        <>
          <strong><Flame size={16} aria-hidden />{stove ? "Stove" : "Campfire"} · Quick snacks</strong>
          <span>Grill one fish for +{LUNCH_ENERGY.grilled_fish} energy. No oven or energy needed.</span>
          <select aria-label="Fish or snack to cook" value={selected ?? ""} onChange={e => setChoice(e.target.value)}>
            <option value="">Choose fish or a snack</option>
            {FISH_SPECIES.filter(item => inventory[item]).map(item => (
              <option key={item} value={item}>{MACHINE_ITEM_CATALOGUE[item].label} ×{inventory[item]}</option>
            ))}
            {SNACKS.map(item => (
              <option key={item} disabled={!available(item)} value={item}>{SNACK_LABEL[item]} (+{LUNCH_ENERGY[item]}) · {ingredients[item]}</option>
            ))}
          </select>
          <div className="sa-lunch-buttons">
            <button type="button" disabled={busy || !selected || full} onClick={() => selected && ask({ action: "grill", item: selected, pack: false, fireId })}>
              Cook &amp; eat
            </button>
            {meals && <button type="button" disabled={busy || !selected || !space} onClick={() => selected && ask({ action: "grill", item: selected, pack: true, fireId })}>
              Cook &amp; pack
            </button>}
          </div>
        </>
      )}
      {meals ? (
        <>
          <strong><Sandwich size={16} aria-hidden />Lunch Bag · {meals.length}/{LUNCH_CAPACITY}</strong>
          {space && (
            <div className="sa-lunch-buttons">
              <select aria-label="Food to pack" value={dish ?? ""} onChange={e => setFood(e.target.value)}>
                <option value="">Choose food</option>
                {FOOD_ITEMS.filter(item => inventory[item]).map(item => (
                  <option key={item} value={item}>{MACHINE_ITEM_CATALOGUE[item].label} ×{inventory[item]}</option>
                ))}
              </select>
              <button type="button" disabled={busy || !dish} onClick={() => dish && ask({ action: "pack", item: dish })}>Pack</button>
            </div>
          )}
          {[...new Set(meals)].map(item => (
            <button key={item} type="button" disabled={busy || full} onClick={() => ask({ action: "eat-lunch", item })}>
              Eat 1 {isFoodItem(item) ? MACHINE_ITEM_CATALOGUE[item].label : SNACK_LABEL[item]} · +{LUNCH_ENERGY[item]} ({meals.filter(m => m === item).length} packed)
            </button>
          ))}
        </>
      ) : <span>Get a Lunch Bag at the General Store to pack meals for later.</span>}
      <span aria-live="polite">{full ? "Energy full" : `Energy ${energy}/${ENERGY_MAX}`}</span>
    </div>
  );
}

export function Campfire({ onClose, ...props }: LunchProps & { fireId: string; onClose: () => void }) {
  useEscape(onClose);
  return (
    <div className="sa-store-scrim" role="dialog" aria-modal="true" aria-label="Campfire"
      onClick={event => { if (event.target === event.currentTarget) onClose(); }}>
      <div className="sa-store-card sa-fire-card">
        <header className="sa-store-head">
          <h2>Campfire</h2>
          <button type="button" className="sa-store-close" aria-label="Close" onClick={onClose}><X size={16} /></button>
        </header>
        <div className="sa-store-panel"><Lunch {...props} /></div>
      </div>
    </div>
  );
}
