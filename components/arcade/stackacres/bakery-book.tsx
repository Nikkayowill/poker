import { BookOpen, Check, LockKeyhole } from "lucide-react";
import { bakeryOrder, bakeryStars, caseSize, flavoursFor, upgrades, type Recipe } from "@/lib/stackacres/bakery";
import { machineItemPlural } from "@/lib/stackacres/machine-items";
import { BAKED_DISHES, dishInputs, dishLabel, dishPrice, onMenu, takeIngredients } from "@/lib/stackacres/restaurant-menu";
import type { RestaurantState } from "@/lib/stackacres/restaurant";
import { IngredientIcon, Pastry } from "./bakery-art";
import styles from "./bakery-game.module.css";

export function BakeryBook({ state, stock, busy, open = false }: {
  state: RestaurantState; stock?: (recipe: Recipe) => void; busy: boolean; open?: boolean;
}) {
  const { recipes = [], display = [] } = state.shift;
  const size = caseSize(recipes.length);
  const perks = upgrades.map(({ at, name, effect }) => <div key={name} data-earned={recipes.length >= at}>
    {recipes.length >= at ? <Check size={16}/> : <LockKeyhole size={15}/>}
    {at} recipes · {name} · {effect}
  </div>);
  return <details className={styles.book} open={open}>
    <summary>
      <BookOpen size={18}/> Recipe book · {recipes.length}/{BAKED_DISHES.length * 3}
      {stock && <span>Display case · {display.length}/{size}</span>}
    </summary>
    <p><small>Mastery: ★ 50% · ★★ 75% · ★★★ 95%, from your best average across mix, bake and decorate.</small></p>
    <p>{stock ? "Use fridge stock now. Get paid at pickup while the dish is on the menu." :
      "Mix, bake and decorate with different flavours. Keep your recipes and upgrades when you buy the bakery."}</p>
    {!stock && perks}
    {BAKED_DISHES.map(dish => {
      const listed = onMenu(state.menu, dish);
      const after = takeIngredients(state.fridge, dish);
      const full = display.length >= size;
      let preview = "";
      if (stock && recipes.some(recipe => recipe.dish === dish)) {
        if (!listed) preview = "Add to Breakfast or Tea to sell.";
        else if (!full && after) {
          const changes = dishInputs(dish).map(({ item }) => `${machineItemPlural(item)} ${state.fridge[item]} → ${after[item] ?? 0}`);
          preview = `Stock one · ${changes.join(" · ")} · Case ${display.length} → ${display.length + 1} · ${dishPrice(dish)} Gold if sold`;
        } else if (!full) {
          preview = dishInputs(dish).map(({ item, quantity }) => `${machineItemPlural(item)} ${state.fridge[item] ?? 0}/${quantity}`).join(" · ");
        }
      }
      return <div key={dish} className={styles.page}>
        {preview && <p className={styles.comparison}>{preview}</p>}
        <strong>{dishLabel(dish)}</strong>
        {flavoursFor(dish).mixes.map((flavour, mix) => {
          const matches = (recipe: Recipe) => recipe.dish === dish && recipe.mix === mix;
          const recipe = recipes.find(matches);
          const learned = !!recipe;
          const count = display.filter(matches).length;
          return <button key={mix} data-earned={learned}
            disabled={!stock || busy || !learned || !listed || !after || full}
            onClick={() => stock?.({ dish, mix })}>
            {recipe?.signature ? <svg className={styles.signature} viewBox="0 0 300 180" aria-label={`Your best ${flavour} ${dishLabel(dish)}`}>
              <Pastry order={bakeryOrder(state.seed, { dish, guest: "maya", id: `book-${mix}` })} bake={recipe.signature}/>
            </svg> : <IngredientIcon flavour={flavour}/>}{flavour}{count > 0 && ` ×${count}`}
            {recipe?.bakes ? <small aria-label={`${bakeryStars(recipe.best)} mastery stars, ${recipe.bakes} bakes`}>
              {"★".repeat(bakeryStars(recipe.best))}{"☆".repeat(3 - bakeryStars(recipe.best))} · Best {Math.round((recipe.best ?? 0) * 100)}% · {recipe.bakes} baked
            </small> : null}
            <small>{!learned ? "Undiscovered" : !stock ? "Learned" : !listed ? "Off menu" :
              full ? "Case full" : !after ? "Refill fridge" : "Stock one"}</small>
          </button>;
        })}
      </div>;
    })}
    {stock && perks}
  </details>;
}
