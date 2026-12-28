import { BookOpen, Check, LockKeyhole } from "lucide-react";
import { caseSize, flavoursFor, upgrades, type Recipe } from "@/lib/stackacres/bakery";
import { BAKED_DISHES, dishLabel, platesLeft } from "@/lib/stackacres/restaurant-menu";
import type { RestaurantState } from "@/lib/stackacres/restaurant";
import { IngredientIcon } from "./bakery-art";
import styles from "./bakery-game.module.css";

export function BakeryBook({ state, stock, busy }: {
  state: RestaurantState; stock?: (recipe: Recipe) => void; busy: boolean;
}) {
  const { recipes = [], display = [] } = state.shift;
  const size = caseSize(recipes.length);
  return <details className={styles.book}>
    <summary>
      <BookOpen size={18}/> Recipe book · {recipes.length}/{BAKED_DISHES.length * 3}
      {stock && <span>Display case · {display.length}/{size}</span>}
    </summary>
    <p>{stock ? "Use one batch of fridge ingredients per bake. Pickup guests buy displayed items on the current menu, even while you’re away." :
      "Mix, bake and decorate with different flavours. Keep your recipes and upgrades when you buy the bakery."}</p>
    {upgrades.map(({ at, name, effect }) => <div key={name} data-earned={recipes.length >= at}>
      {recipes.length >= at ? <Check size={16}/> : <LockKeyhole size={15}/>}
      {at} recipes · {name} · {effect}
    </div>)}
    {BAKED_DISHES.map(dish => <div key={dish} className={styles.page}>
      <strong>{dishLabel(dish)}</strong>
      {flavoursFor(dish).mixes.map((flavour, mix) => {
        const matches = (recipe: Recipe) => recipe.dish === dish && recipe.mix === mix;
        const learned = recipes.some(matches);
        const count = display.filter(matches).length;
        const canMake = platesLeft(state.fridge, dish) > 0;
        const listed = state.menu.lunch.includes(dish) || state.menu.dinner.includes(dish);
        return <button key={mix} data-earned={learned}
          disabled={!stock || busy || !learned || !listed || !canMake || display.length >= size}
          onClick={() => stock?.({ dish, mix })}>
          <IngredientIcon flavour={flavour}/>{flavour}{count > 0 && ` ×${count}`}
          <small>{!learned ? "Undiscovered" : !stock ? "Learned" : !listed ? "Off menu" :
            display.length >= size ? "Case full" : !canMake ? "Refill fridge" : "Stock one"}</small>
        </button>;
      })}
    </div>)}
  </details>;
}
