/**
 * What the store page says about the game (components/arcade/stackacres/stackacres-store-page.tsx). Every number
 * here is counted from the game's own lists in store-page.test.ts, so the page cannot promise more than is in it.
 */

import { STACKACRES_CROPS } from "./catalogue";
import { FISH_SPECIES } from "./fishing";
import { FRIENDSHIP_NPCS } from "./friendship";
import { seasons } from "./regional";

export interface StoreShot {
  /** The picture's name under public/stackacres-site/store, without its size or ending. */
  readonly file: string;
  readonly alt: string;
}

interface StoreStop extends StoreShot {
  readonly title: string;
  readonly line: string;
}

const WORDS = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve",
  "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen", "twenty"] as const;

/** "sixteen" for 16, and the figure itself past twenty. */
export function countWord(count: number): string {
  return WORDS[count] ?? String(count);
}

const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

export const STORE_PITCH = "A cozy farming game made for a phone held sideways. Grow a farm that feeds a town.";

export const STORE_HERO: StoreShot = {
  file: "farm",
  alt: "The game at phone size: a red barn and silo, a field of carrots and wheat, and the farmer standing in the yard.",
};

export const STORE_TOUR: readonly StoreStop[] = [
  {
    file: "animals",
    title: "Raise animals you name",
    line: "Hens, sheep and cows have names, coats and family lines. Feed them and look in on them, and the herd grows.",
    alt: "A cow, a sheep and hens grazing between the trees by the hen house.",
  },
  {
    file: "lake",
    title: `Fish for ${countWord(FISH_SPECIES.length)} kinds of fish`,
    line: "Cast from the dock or the bank, play the fish in, and fill the notebook. A few old legends take real patience.",
    alt: "The farmer on the wooden dock at the lake, beside a rowing boat and washing on the line.",
  },
  {
    file: "town",
    title: "Help a town get back on its feet",
    line: `Your harvest stocks the shelter and the grocery. ${capital(countWord(FRIENDSHIP_NPCS.length))} neighbours remember what you bring them.`,
    alt: "Town Square with its fountain, market stalls and townspeople walking about.",
  },
  {
    file: "market",
    title: "Sell at the Market, then own it",
    line: "Work a kitchen shift, keep the shelves stocked, and buy the Market, the restaurant or the bakery once you can afford them.",
    alt: "Inside the town Market: shelves of goods, a produce stand and shoppers at the tills.",
  },
  {
    file: "night",
    title: "Stay out until the lamps come on",
    line: `Days turn to evening, weather rolls through, and ${countWord(seasons.length)} seasons change what grows.`,
    alt: "The farmyard after dark, with lamps lit by the farmhouse door.",
  },
  {
    file: "home",
    title: "Come home, cook and sleep",
    line: "Cook supper in your own kitchen, go to bed, and wake to a new morning. Your farm saves as you play.",
    alt: "Inside the farmhouse: a kitchen, a fireplace, a rug with armchairs, and a bed.",
  },
];

export const STORE_GROW_LINE = `Dig your beds, water in the morning and bring in ${countWord(STACKACRES_CROPS.length)} crops.`;

export const STORE_FACTS: readonly { readonly title: string; readonly line: string }[] = [
  { title: "Pay once", line: "One price for the whole game. There are no ads." },
  { title: "Nothing to install", line: "It plays in your browser. Add it to your home screen and it opens like an app." },
  { title: "Phone, tablet or computer", line: "Made for a phone held sideways, with touch, mouse and keyboard controls." },
  { title: "Your farm goes with you", line: "Farms are saved to your account, so yours is there wherever you sign in." },
  { title: "Money back", line: "Ask for a full refund within 14 days if you have played under 2 hours." },
];
