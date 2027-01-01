"use client";

import { useState } from "react";
import { Flame, Sandwich } from "lucide-react";
import { ENERGY_MAX, FOOD_ITEMS, isFoodItem } from "@/lib/stackacres/energy";
import { FISH_SPECIES, isFishSpecies } from "@/lib/stackacres/fishing";
import type { StackAcresInventory } from "@/lib/stackacres/inventory";
import { LUNCH_CAPACITY, LUNCH_ENERGY, type LunchAction, type LunchItem } from "@/lib/stackacres/lunch";
import { MACHINE_ITEM_CATALOGUE } from "@/lib/stackacres/machine-items";

export interface LunchProps {
  meals: LunchItem[] | null;
  energy: number;
  busy: boolean;
  inventory: StackAcresInventory;
  ask: (action: LunchAction) => void;
}

export function Lunch({ meals, energy, busy, inventory, ask, stove = false, indoors }: LunchProps & { stove?: boolean; indoors?: boolean }) {
  const [choice, setChoice] = useState("");
  const [food, setFood] = useState("");
  const fish = isFishSpecies(choice) && inventory[choice] ? choice : null;
  const dish = isFoodItem(food) && inventory[food] ? food : null;
  const full = energy >= ENERGY_MAX;
  const space = meals && meals.length < LUNCH_CAPACITY;
  return (
    <div className="sa-lunch">
      {!indoors && (
        <>
          <strong><Flame size={16} aria-hidden />{stove ? "Stove" : "Campfire"} · +{LUNCH_ENERGY.grilled_fish} energy</strong>
          <select aria-label="Fish to grill" value={fish ?? ""} onChange={e => setChoice(e.target.value)}>
            <option value="">Choose a fish to grill</option>
            {FISH_SPECIES.filter(item => inventory[item]).map(item => (
              <option key={item} value={item}>{MACHINE_ITEM_CATALOGUE[item].label} ×{inventory[item]}</option>
            ))}
          </select>
          <div className="sa-lunch-buttons">
            <button type="button" disabled={busy || !fish || full} onClick={() => fish && ask({ action: "grill", item: fish, pack: false })}>
              Grill &amp; eat
            </button>
            {meals && <button type="button" disabled={busy || !fish || !space} onClick={() => fish && ask({ action: "grill", item: fish, pack: true })}>
              Grill &amp; pack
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
              Eat 1 {item === "grilled_fish" ? "Grilled Fish" : MACHINE_ITEM_CATALOGUE[item].label} · +{LUNCH_ENERGY[item]} ({meals.filter(m => m === item).length} packed)
            </button>
          ))}
        </>
      ) : <span>Get a Lunch Bag at the General Store to pack meals for later.</span>}
      <span role="status">{full ? "Energy full" : `Energy ${energy}/${ENERGY_MAX}`}</span>
    </div>
  );
}
