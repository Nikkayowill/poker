/** What home-made feed costs and adds, for the Feed shelf to say beside its sacks. */

import { STACKACRES_MARKET_ANIMALS, STACKACRES_MARKET_LIVESTOCK, stackacresStockNoun } from "./catalogue";
import { machineItemLabel } from "./machine-items";
import { RECIPE_CATALOGUE, recipeRawGoldValue } from "./recipes";

/** Gold one serving of ground feed would have sold for as crops. */
export function groundServingGold(): number {
  return recipeRawGoldValue("cattle_feed");
}

export function groundFeedLines(): string[] {
  const { inputs, output } = RECIPE_CATALOGUE.cattle_feed;
  const from = inputs.map((input) => machineItemLabel(input.item, input.quantity)).join(" and ");
  const gains = STACKACRES_MARKET_LIVESTOCK.map((stock) => {
    const { pricePerWeight, maxFeedWeight } = STACKACRES_MARKET_ANIMALS[stock];
    return `${pricePerWeight} Gold to a ${stackacresStockNoun(stock, 1)}'s price, for up to ${maxFeedWeight} meals`;
  });
  return [
    `Cows, hogs and steers eat Cattle Feed too. ${from} grinds into ${output.quantity}, about ${Math.round(groundServingGold())} Gold a serving.`,
    `Each meal of it adds ${gains.join(", and ")}. A sack adds nothing.`,
  ];
}
