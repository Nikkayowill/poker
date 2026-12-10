/**
 * Buying the Market: the price, the loan, and what the owner says.
 *
 * WHERE GOLD ENTERS AND LEAVES. Gold leaves the wallet at the sale, all of it for cash, or the down payment
 * for a loan. Under a loan the rest is owed. Gold comes back as the store's takings (./grocery-economy.ts),
 * with a share of each emptied till going to the loan until it is cleared. The player can also pay the loan
 * down from the wallet whenever they like. Nothing is ever taken from the wallet without the player asking.
 *
 * THE LOAN IS PLAIN ON PURPOSE. Interest is one flat markup on what is borrowed, worked out when the loan is
 * made and never again: 25% for borrowing the lot, falling in a straight line to nothing for paying it all
 * down. It does not compound and nothing is added later, so what is owed is a number the player can read off
 * the screen at the moment they agree to it.
 *
 * Pure. The server (lib/server/stackacres-service.ts) runs the same functions on the same inputs, so the
 * sum the dialog shows is the sum the sale takes.
 */

/** What the Market costs, in Gold. */
export const MARKET_PRICE = 100_000;

/** The interest on a loan with nothing put down, as a share of what is borrowed. */
export const LOAN_RATE_AT_ZERO_DOWN = 0.25;

/**
 * The share of each till emptied that goes to the loan while one is owed. The rest is the player's. At a
 * quarter, a loan with nothing down took most of a year to clear on the starting crew; at a half it is two
 * months, or one with the full crew.
 */
export const LOAN_TILL_SHARE = 0.5;

/** `LOAN_TILL_SHARE` as the words a screen says it in, so the copy cannot drift from the number. */
export function tillShareLabel(): string {
  if (LOAN_TILL_SHARE === 0.5) return "Half";
  if (LOAN_TILL_SHARE === 0.25) return "A quarter";
  return `${Math.round(LOAN_TILL_SHARE * 100)}%`;
}

/** The down payments the owner offers, in Gold. Any whole number below the price is accepted. */
export const DOWN_PAYMENT_CHOICES: readonly number[] = [0, 10_000, 25_000, 50_000, 75_000];

/** The game days of the week (0 to 6) he is in town. Twice a week. */
export const OWNER_VISIT_DAYS: readonly number[] = [2, 5];
/** He is about the Market from this game hour to that one on those days. */
export const OWNER_VISIT_FROM_HOUR = 10;
export const OWNER_VISIT_TO_HOUR = 15;

export interface LoanTerms {
  /** Gold paid now. */
  readonly down: number;
  /** What is borrowed: the price less the down payment. */
  readonly borrowed: number;
  /** The interest on it, in Gold. */
  readonly interest: number;
  /** What is owed once the sale is made: borrowed plus interest. */
  readonly owed: number;
  /** The interest as a share of what is borrowed, for the dialog to say. */
  readonly rate: number;
}

/** Whether `down` is a down payment a loan can be made on. */
export function isLoanDown(down: number): boolean {
  return Number.isInteger(down) && down >= 0 && down < MARKET_PRICE;
}

/**
 * What a loan with this much down comes to. Throws on a down payment a loan cannot be made on, so the
 * server cannot take a sale the dialog could not have offered.
 */
export function loanTerms(down: number): LoanTerms {
  if (!isLoanDown(down)) throw new Error(`A loan cannot be made on a down payment of ${down}.`);
  const borrowed = MARKET_PRICE - down;
  const rate = LOAN_RATE_AT_ZERO_DOWN * (borrowed / MARKET_PRICE);
  const interest = Math.round(borrowed * rate);
  return { down, borrowed, interest, owed: borrowed + interest, rate };
}

/** How the takings from an emptied till divide while a loan is owed. */
export function splitTill(takings: number, owed: number): { toLoan: number; toPlayer: number } {
  const gross = Math.max(0, Math.floor(takings));
  const toLoan = Math.min(Math.max(0, Math.floor(owed)), Math.floor(gross * LOAN_TILL_SHARE));
  return { toLoan, toPlayer: gross - toLoan };
}

/** What a payment from the wallet does: never more than is owed, never more than is asked. */
export function payoff(owed: number, amount: number): number {
  return Math.max(0, Math.min(Math.floor(owed), Math.floor(amount)));
}

/** Whether the owner is about the Market on this game day and hour. */
export function ownerIsInTown(day: number, hour: number): boolean {
  const weekday = ((Math.floor(day) % 7) + 7) % 7;
  return OWNER_VISIT_DAYS.includes(weekday) && hour >= OWNER_VISIT_FROM_HOUR && hour < OWNER_VISIT_TO_HOUR;
}

/** Where the owner is: about the Market now (until the hour given), or this many whole game days away. */
export function ownerVisit(day: number, hour: number): { here: true; until: number } | { here: false; inDays: number } {
  if (ownerIsInTown(day, hour)) return { here: true, until: OWNER_VISIT_TO_HOUR };
  const today = Math.floor(day);
  for (let ahead = hour < OWNER_VISIT_FROM_HOUR ? 0 : 1; ahead <= 7; ahead++) {
    if (OWNER_VISIT_DAYS.includes((((today + ahead) % 7) + 7) % 7)) return { here: false, inDays: ahead };
  }
  return { here: false, inDays: 7 };
}

/** "10,000 Gold". */
export function goldLabel(amount: number): string {
  return `${Math.round(amount).toLocaleString("en-US")} Gold`;
}

/** The owner's name, and his men's. */
export const MARKET_OWNER = { id: "marlowe", name: "Mr. Marlowe", guards: ["rocco", "dutch"] } as const;

/** What the owner says. Each is one thing on screen with its buttons under it. */
export const OWNER_LINES = {
  hello: "So you're the one working Ray's old acres. Marlowe. I own the Market.",
  introduce: "I farm just up the road. I'd like to buy the Market from you.",
  price: `It's ${goldLabel(MARKET_PRICE)}. How will you pay? Cash outright, or pay me over time from a loan?`,
  loan: "Put something down and I'll take less interest. Nothing down is fine too. It's 25% on what you borrow, and every Gold you put down brings it lower.",
  short: "Come back when you've got it. I'm in town twice a week.",
  sold: "Pleasure doing business. It's yours. You won't be seeing me again.",
} as const;
