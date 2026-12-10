export interface StackAcresOffer {
  unitAmount: number;
  currency: string;
}

/** The price as the player sees it, read from the Stripe Price, never typed in. */
export function formatStackAcresPrice(offer: StackAcresOffer): string {
  return new Intl.NumberFormat("en-US", { style: "currency", currency: offer.currency.toUpperCase() }).format(
    offer.unitAmount / 100,
  );
}
