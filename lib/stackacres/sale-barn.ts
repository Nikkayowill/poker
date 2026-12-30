/** Hank's sale barn: where hogs and steers are bought young and sold fat. */

import { animalRoom, barnComfort } from "./barn";
import {
  STACKACRES_CATALOGUE,
  STACKACRES_MARKET_ANIMALS,
  STACKACRES_MARKET_LIVESTOCK,
  isMarketLivestock,
  marketAnimalPrice,
  marketAnimalWeight,
  type StackAcresMarketLivestock,
  type StackAcresStock,
} from "./catalogue";
import { mealsToGrow } from "./feeding";

export const MARKET_ANIMAL_NOT_COLLECTED = "Hogs and steers aren't collected. Sell them at the sale barn in town.";

export interface ShippedAnimal {
  unitId: string;
  stock: StackAcresMarketLivestock;
  weight: number;
  gold: number;
}

export interface StackAcresShipment {
  animals: ShippedAnimal[];
  gold: number;
  paid: number;
}

export interface MarketAnimalRow {
  id: string;
  stock: StackAcresStock;
  yieldQuantity: number;
  feedBonus?: number;
}

export function marketWeightOf(unit: MarketAnimalRow & { stock: StackAcresMarketLivestock }): number {
  return marketAnimalWeight(unit.stock, unit.yieldQuantity, unit.feedBonus ?? 0);
}

export function maxMarketWeight(stock: StackAcresMarketLivestock): number {
  const def = STACKACRES_MARKET_ANIMALS[stock];
  return def.baseWeight + def.maxFeedWeight;
}

export function shippedLine(unit: MarketAnimalRow): ShippedAnimal | null {
  if (!isMarketLivestock(unit.stock)) return null;
  const stock = unit.stock;
  const weight = marketWeightOf({ ...unit, stock });
  return { unitId: unit.id, stock, weight, gold: marketAnimalPrice(stock, weight) };
}

export function shipmentGold(lines: readonly ShippedAnimal[]): number {
  return lines.reduce((total, line) => total + line.gold, 0);
}

export function shippedAnimalLabel(line: ShippedAnimal): string {
  return `${STACKACRES_CATALOGUE[line.stock].label}, weight ${line.weight}: ${line.gold.toLocaleString()} Gold`;
}

interface FeederOffer {
  stock: StackAcresMarketLivestock;
  label: string;
  price: number;
  blurb: string;
}

function hoursLabel(ms: number): string {
  const hours = Math.round(ms / 3_600_000);
  return hours === 1 ? "1 real hour" : `${hours} real hours`;
}

/** The most it can weigh the moment it is grown. A Barn spaces its meals out, and each meal adds one. */
export function grownWeight(stock: StackAcresMarketLivestock, hasBarn: boolean): number {
  const def = STACKACRES_MARKET_ANIMALS[stock];
  return def.baseWeight + Math.min(def.maxFeedWeight, mealsToGrow(stock, barnComfort(hasBarn)));
}

/** What the Bigger Barn does to the animals raised for sale, said before it is built. */
export function barnWeightLine(): string {
  const worth = (hasBarn: boolean) => STACKACRES_MARKET_LIVESTOCK.map((stock) => marketAnimalPrice(stock, grownWeight(stock, hasBarn)).toLocaleString()).join(" and ");
  const [without, withIt] = [worth(false), worth(true)];
  return without === withIt ? "" : `Hogs and steers grow up lighter, worth up to ${withIt} Gold, not ${without}. Keep one longer and it catches up.`;
}

export function feederOffers(hasBarn = false): FeederOffer[] {
  return STACKACRES_MARKET_LIVESTOCK.map((stock) => {
    const def = STACKACRES_MARKET_ANIMALS[stock];
    const catalogue = STACKACRES_CATALOGUE[stock];
    const low = marketAnimalPrice(stock, def.baseWeight);
    const grown = marketAnimalPrice(stock, grownWeight(stock, hasBarn));
    const high = marketAnimalPrice(stock, maxMarketWeight(stock));
    const food = def.fattensOn.includes("corn") ? "corn or cattle feed" : "cattle feed";
    return {
      stock,
      label: def.feederLabel,
      price: catalogue.seedCost,
      blurb:
        `Ready to sell in ${hoursLabel(catalogue.durationMs)}. Worth ${low.toLocaleString()} Gold, ` +
        `up to ${grown.toLocaleString()} if you feed it ${food}.` +
        (grown < high ? ` In your Barn it eats less often, so keep it longer for up to ${high.toLocaleString()}.` : ""),
    };
  });
}

interface SaleBarnPen {
  stock: StackAcresMarketLivestock;
  owned: number;
  cap: number;
  ready: ShippedAnimal[];
}

export function saleBarnPens(
  units: readonly (MarketAnimalRow & { state: string; away?: unknown })[],
  capacity: Readonly<Partial<Record<StackAcresStock, number>>>,
  hasBarn: boolean,
): SaleBarnPen[] {
  return STACKACRES_MARKET_LIVESTOCK.map((stock) => {
    const mine = units.filter((unit) => unit.stock === stock);
    const ready = mine
      .filter((unit) => unit.state === "ready" && !unit.away)
      .map(shippedLine)
      .filter((line): line is ShippedAnimal => line !== null);
    return {
      stock,
      owned: mine.length,
      cap: animalRoom(capacity[stock] ?? 0, hasBarn),
      ready,
    };
  });
}
