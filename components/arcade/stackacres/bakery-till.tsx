import { BookOpen } from "lucide-react";
import { caseSize, flavoursFor } from "@/lib/stackacres/bakery";
import { machineItemIcon, machineItemLabel } from "@/lib/stackacres/machine-items";
import type { RestaurantState } from "@/lib/stackacres/restaurant";
import { BAKED_DISHES, SHIFT_IDS, dishInputs, dishLabel, onMenu, platesLeft } from "@/lib/stackacres/restaurant-menu";
import { hoursFor } from "@/lib/stackacres/restaurant-shift";
import type { PainterName } from "./stackacres-art";
import { StackAcresIcon } from "./stackacres-icon";
import styles from "./bakery-game.module.css";

const ingredients = [...new Set(BAKED_DISHES.flatMap(dish => dishInputs(dish).map(input => input.item)))];
const hours = hoursFor("bakery");

export function BakeryStock({ state, onBook, refill }: { state: RestaurantState; onBook: () => void; refill: React.ReactNode }) {
  const { recipes = [], display = [] } = state.shift;
  const size = caseSize(recipes.length);
  const listed = recipes.filter(recipe => onMenu(state.menu, recipe.dish));
  const hint = !recipes.length ? "Finish a bake to learn your first recipe."
    : !listed.length ? "Add a learned dish to Breakfast or Tea."
    : !listed.some(({ dish }) => platesLeft(state.fridge, dish)) ? "Refill the fridge to stock the case."
    : "Stock a recipe for pickup. No cook needed.";
  return (
    <section className={`sa-grocery-card ${styles.case}`} aria-label="Bakery stock">
      <h3 className="sa-grocery-kicker">Display case · {display.length}/{size}</h3>
      <div className={styles.shelf} aria-hidden="true">
        {Array.from({ length: size }, (_, i) => (
          <span key={i}>
            {display[i] && <StackAcresIcon name={machineItemIcon(display[i].dish) as PainterName} size={32} />}
          </span>
        ))}
      </div>
      {display.length === 0 && <p className="sa-grocery-note">{hint}</p>}
      {recipes.map(({ dish, mix }) => {
        const count = display.filter(item => item.dish === dish && item.mix === mix).length;
        if (!count) return null;
        const menus = SHIFT_IDS.filter(id => state.menu[id].includes(dish)).map(id => hours[id].label);
        return <p className={menus.length ? "sa-grocery-note" : "sa-grocery-note is-warn"} key={dish + mix}>
          {flavoursFor(dish).mixes[mix]} {dishLabel(dish)} ×{count} · {menus.join(" & ") || "Off menu · add it back"}
        </p>;
      })}
      <p className={styles.fridge}>
        <strong>Fridge</strong>
        {ingredients.filter(item => item === "flour" || state.fridge[item]).map(item =>
          <span key={item}>{machineItemLabel(item, state.fridge[item] ?? 0)}</span>
        )}
      </p>
      <div className={`sa-grocery-advice-keys ${styles.stockActions}`}>
        <button type="button" className="sa-cta" onClick={onBook}><BookOpen size={16} aria-hidden /> Recipe book</button>
        {refill}
      </div>
    </section>
  );
}

export function BakerySales({ state }: { state: RestaurantState }) {
  const { served, caseSales } = state.shift;
  const { takings, wages } = state.till;
  // Sales are whole Gold. The existing payout floors the net, so a partial wage costs a whole Gold.
  return (
    <dl className={styles.sales} aria-label="Since last collection">
      {caseSales ? <>
        <div><dt>Case pickups ×{caseSales.count}</dt><dd>{caseSales.takings.toLocaleString()} Gold</dd></div>
        <div><dt>Kitchen orders ×{served - caseSales.count}</dt><dd>{(takings - caseSales.takings).toLocaleString()} Gold</dd></div>
      </> : takings > 0 && <div><dt>Earlier sales</dt><dd>Breakdown starts after collection</dd></div>}
      <div><dt>Takings</dt><dd>{takings.toLocaleString()} Gold</dd></div>
      <div><dt>Wages{!Number.isInteger(wages) && " (rounded up)"}</dt><dd>{Math.ceil(wages).toLocaleString()} Gold</dd></div>
    </dl>
  );
}
