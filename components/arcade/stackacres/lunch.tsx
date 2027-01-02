"use client";

import { useState } from "react";
import { Flame, Sandwich, Utensils, X, Zap } from "lucide-react";
import { ENERGY_MAX, FOOD_ITEMS, isFoodItem, type FoodItem } from "@/lib/stackacres/energy";
import { isFishSpecies } from "@/lib/stackacres/fishing";
import { STACKACRES_EQUIPMENT_DEFS } from "@/lib/stackacres/hoes";
import type { StackAcresInventory } from "@/lib/stackacres/inventory";
import { SNACK_INGREDIENTS, SNACK_LABEL, GRILL_CHOICES, LUNCH_CAPACITY, LUNCH_ENERGY, type LunchAction, type LunchItem } from "@/lib/stackacres/lunch";
import { machineItemIcon, MACHINE_ITEM_CATALOGUE } from "@/lib/stackacres/machine-items";
import type { PainterName } from "./stackacres-art";
import { StackAcresIcon } from "./stackacres-icon";
import { useEscape } from "./use-escape";

export interface LunchProps {
  meals: LunchItem[] | null;
  energy: number;
  busy: boolean;
  inventory: StackAcresInventory;
  ask: (action: LunchAction) => void;
}

function MealIcon({ item }: { item: LunchItem }) {
  if (item === "meat_sandwich") return <Sandwich size={24} aria-hidden="true" />;
  const food = isFoodItem(item) ? item : item === "bread_bites" ? "bread" : item === "grilled_fish" ? "fish_fry" : "meat";
  return <StackAcresIcon name={machineItemIcon(food) as PainterName} size={24} />;
}

function QuickSnacks({ meals, energy, busy, inventory, ask, fireId }: LunchProps & { fireId?: string }) {
  const [choice, setChoice] = useState("");
  const bread = inventory.bread ?? 0;
  const meat = inventory.meat ?? 0;
  const recipes = GRILL_CHOICES.filter(item => {
    if (isFishSpecies(item)) return !!inventory[item];
    if (item === "bread_bites") return bread > 0;
    if (item === "seared_meat") return meat > 0;
    return bread > 0 && meat > 0;
  });
  const selected = recipes.find(item => item === choice) ?? (!choice && recipes.length === 1 ? recipes[0] : undefined);
  const full = energy >= ENERGY_MAX;
  const packed = meals?.length === LUNCH_CAPACITY;
  const cook = (pack: boolean) => {
    if (selected) ask({ action: "grill", item: selected, pack, fireId });
  };
  return (
    <section className="sa-snacks" aria-label="Quick snacks">
      <div className="sa-lunch-title"><Flame size={20} aria-hidden="true" />Quick snacks</div>
      {recipes.length ? (
        <>
          <select aria-label="Fish or snack to cook" value={selected ?? ""} onChange={e => setChoice(e.target.value)} disabled={busy}>
            <option value="" disabled>Choose a snack</option>
            {recipes.map(item => (
              <option key={item} value={item}>{isFishSpecies(item)
                ? `Grill ${MACHINE_ITEM_CATALOGUE[item].label} (+${LUNCH_ENERGY.grilled_fish})`
                : `${SNACK_LABEL[item]} (+${LUNCH_ENERGY[item]})`}</option>
            ))}
          </select>
          <span className="sa-lunch-hint">{selected
            ? isFishSpecies(selected) ? `Uses 1 ${MACHINE_ITEM_CATALOGUE[selected].label} · ${inventory[selected]} on hand` : `Uses ${SNACK_INGREDIENTS[selected]}`
            : "Cook with what you have. No energy needed."}</span>
          <div className="sa-lunch-buttons">
            <button type="button" disabled={busy || !selected || full} onClick={() => cook(false)}>Cook &amp; eat</button>
            {meals && <button type="button" disabled={busy || !selected || packed} onClick={() => cook(true)}>
              {packed ? "Bag full" : "Cook & pack"}
            </button>}
          </div>
        </>
      ) : <span className="sa-lunch-hint">Bring a fish, bread or game meat to cook a snack. You can cook even at zero energy.</span>}
    </section>
  );
}

export function PackFood({ item, inventory, busy, ask }: Pick<LunchProps, "inventory" | "busy" | "ask"> & { item: FoodItem }) {
  return (
    <button type="button" disabled={busy}
      aria-label={`Pack ${MACHINE_ITEM_CATALOGUE[item].label}, +${LUNCH_ENERGY[item]} energy, ${inventory[item]} available`}
      onClick={() => ask({ action: "pack", item })}>
      <MealIcon item={item} />
      <span>{MACHINE_ITEM_CATALOGUE[item].label} ×{inventory[item]}<small>+{LUNCH_ENERGY[item]} energy</small></span>
      <b>Pack</b>
    </button>
  );
}

export function Lunch(props: LunchProps & { stove?: boolean; fireId?: string; packedOnly?: boolean; showEnergy?: boolean }) {
  const { meals, energy, busy, inventory, ask, stove, fireId, packedOnly } = props;
  const cooking = stove || !!fireId;
  const full = energy >= ENERGY_MAX;
  const ready = FOOD_ITEMS.filter(item => inventory[item]);
  const space = meals && meals.length < LUNCH_CAPACITY;
  return (
    <div className="sa-lunch">
      {cooking && <QuickSnacks {...props} />}
      <section className="sa-lunch-bag" aria-label="Lunch Bag">
        <div className="sa-lunch-title">
          <StackAcresIcon name="ico-lunch-bag" size={24} />
          Lunch Bag
          {meals && <span aria-live="polite">{meals.length}/{LUNCH_CAPACITY} packed</span>}
        </div>
        {(!packedOnly || props.showEnergy) && (
          <div className="sa-lunch-energy" aria-live="polite">
            <Zap size={15} aria-hidden="true" fill="#ffcf58" />
            {full ? "Energy full" : `Energy ${energy}/${ENERGY_MAX}`}
            <span aria-hidden="true"><i style={{ width: `${100 * energy / ENERGY_MAX}%` }} /></span>
          </div>
        )}
        {!meals ? (
          <span className="sa-lunch-hint">
            Pack {LUNCH_CAPACITY} meals and eat anywhere. Buy a Lunch Bag for {STACKACRES_EQUIPMENT_DEFS.lunch_bag.gold.toLocaleString("en-US")} Gold
            under <b>Tools</b> at the <b>General Store</b>.
          </span>
        ) : (
          <>
            <div className="sa-meal-slots">
              {Array.from({ length: LUNCH_CAPACITY }, (_, index) => {
                const item = meals[index];
                if (!item) return (
                  <span key={index} className="sa-meal-empty" aria-hidden="true">
                    <Utensils size={18} />Empty
                  </span>
                );
                const label = isFoodItem(item) ? MACHINE_ITEM_CATALOGUE[item].label : SNACK_LABEL[item];
                const gain = Math.min(LUNCH_ENERGY[item], ENERGY_MAX - energy);
                return (
                  <button key={index} type="button" data-packed-meal disabled={busy || full}
                    aria-label={full ? `${label}, energy full` : `Eat 1 ${label}, +${gain} energy`}
                    onClick={() => ask({ action: "eat-lunch", item })}>
                    <MealIcon item={item} />
                    <span>{label}</span>
                    <b>{full ? `+${LUNCH_ENERGY[item]} energy` : `Eat +${gain}`}</b>
                  </button>
                );
              })}
            </div>
            {!packedOnly && space && (ready.length ? (
              <div className="sa-pack-list">
                {ready.map(item => (
                  <PackFood key={item} item={item} {...props} />
                ))}
              </div>
            ) : !meals.length && (
              <span className="sa-lunch-hint">{cooking
                ? "Pack a cooked snack or bring bread from the Bakery."
                : "Buy bread at the Bakery or cook at your stove or a campfire. Pack food here to eat on the go."}</span>
            ))}
          </>
        )}
      </section>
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
