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
import { hungerWindowMs } from "./units";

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

/**
 * The most one can weigh by sale day. It gains by the meal, and in a Bigger Barn it goes longer between meals, so
 * there it has fewer of them to gain by.
 */
export function maxMarketWeight(stock: StackAcresMarketLivestock, hasBarn: boolean): number {
  const def = STACKACRES_MARKET_ANIMALS[stock];
  const { durationMs, hungerMs } = STACKACRES_CATALOGUE[stock];
  const meals = hungerMs === null ? 0 : Math.floor(durationMs / hungerWindowMs(hungerMs, barnComfort(hasBarn)));
  return def.baseWeight + Math.min(def.maxFeedWeight, meals);
}

/** What the Bigger Barn costs a farm that fattens animals, said before it is bought. */
export function barnFatteningLine(): string {
  const best = STACKACRES_MARKET_LIVESTOCK.map((stock) => {
    const price = (hasBarn: boolean) => marketAnimalPrice(stock, maxMarketWeight(stock, hasBarn)).toLocaleString();
    return `a ${STACKACRES_CATALOGUE[stock].label.toLowerCase()} sells for up to ${price(true)} Gold, not ${price(false)}`;
  });
  return `Fewer meals fatten hogs and steers less: ${best.join(", and ")}.`;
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
  return hours === 1 ? "1 hour" : `${hours} hours`;
}

export function feederOffers(hasBarn: boolean): FeederOffer[] {
  return STACKACRES_MARKET_LIVESTOCK.map((stock) => {
    const def = STACKACRES_MARKET_ANIMALS[stock];
    const catalogue = STACKACRES_CATALOGUE[stock];
    const low = marketAnimalPrice(stock, def.baseWeight);
    const high = marketAnimalPrice(stock, maxMarketWeight(stock, hasBarn));
    const food = def.fattensOn.includes("corn") ? "corn or cattle feed" : "cattle feed";
    return {
      stock,
      label: def.feederLabel,
      price: catalogue.seedCost,
      blurb:
        `Ready to sell in ${hoursLabel(catalogue.durationMs)}. Worth ${low.toLocaleString()} Gold, ` +
        `up to ${high.toLocaleString()} if you feed it ${food}.`,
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
