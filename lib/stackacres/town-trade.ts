export const BAKERY_BREAD_PRICE = 40;
export const MARKET_BOOTH_WOOD = 5;

export const SELLING_LICENSE_FLAG = "selling-license";
export const MARKET_BOOTH_FLAG = "market-booth";

export type MarketProgress = "unlicensed" | "licensed" | "built";

export function marketProgress(quantity: (flag: string) => number): MarketProgress {
  if (quantity(MARKET_BOOTH_FLAG) > 0) return "built";
  return quantity(SELLING_LICENSE_FLAG) > 0 ? "licensed" : "unlicensed";
}

export function marketDirections(progress: MarketProgress = "unlicensed") {
  if (progress === "unlicensed") return "Get a selling license at the Post Office counter.";
  if (progress === "licensed") return `Take ${MARKET_BOOTH_WOOD} Wood to the sign left of Cora at the Farmers’ Market in Town Square.`;
  return "Sell from your booth left of Cora at the Farmers’ Market in Town Square.";
}
