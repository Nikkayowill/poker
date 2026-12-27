/**
 * Buying the Market: the price, the loan, and what the owner says. Interest is one flat markup worked out when the
 * loan is made.
 */

export const MARKET_PRICE = 100_000;

export const LOAN_RATE_AT_ZERO_DOWN = 0.25;

export const LOAN_TILL_SHARE = 0.5;

export function tillShareLabel(): string {
  if (LOAN_TILL_SHARE === 0.5) return "Half";
  if (LOAN_TILL_SHARE === 0.25) return "A quarter";
  return `${Math.round(LOAN_TILL_SHARE * 100)}%`;
}

export const DOWN_PAYMENT_CHOICES: readonly number[] = [0, 10_000, 25_000, 50_000, 75_000];

export const OWNER_VISIT_DAYS: readonly number[] = [2, 5];
export const OWNER_VISIT_FROM_HOUR = 10;
export const OWNER_VISIT_TO_HOUR = 15;

export interface LoanTerms {
  readonly down: number;
  readonly borrowed: number;
  readonly interest: number;
  readonly owed: number;
  readonly rate: number;
}

export function isLoanDown(down: number): boolean {
  return Number.isInteger(down) && down >= 0 && down < MARKET_PRICE;
}

export function loanTerms(down: number): LoanTerms {
  if (!isLoanDown(down)) throw new Error(`A loan cannot be made on a down payment of ${down}.`);
  const borrowed = MARKET_PRICE - down;
  const rate = LOAN_RATE_AT_ZERO_DOWN * (borrowed / MARKET_PRICE);
  const interest = Math.round(borrowed * rate);
  return { down, borrowed, interest, owed: borrowed + interest, rate };
}

export function splitTill(takings: number, owed: number): { toLoan: number; toPlayer: number } {
  const gross = Math.max(0, Math.floor(takings));
  const toLoan = Math.min(Math.max(0, Math.floor(owed)), Math.floor(gross * LOAN_TILL_SHARE));
  return { toLoan, toPlayer: gross - toLoan };
}

export function payoff(owed: number, amount: number): number {
  return Math.max(0, Math.min(Math.floor(owed), Math.floor(amount)));
}

export function ownerIsInTown(day: number, hour: number): boolean {
  const weekday = ((Math.floor(day) % 7) + 7) % 7;
  return OWNER_VISIT_DAYS.includes(weekday) && hour >= OWNER_VISIT_FROM_HOUR && hour < OWNER_VISIT_TO_HOUR;
}

export function ownerVisit(day: number, hour: number): { here: true; until: number } | { here: false; inDays: number } {
  if (ownerIsInTown(day, hour)) return { here: true, until: OWNER_VISIT_TO_HOUR };
  const today = Math.floor(day);
  for (let ahead = hour < OWNER_VISIT_FROM_HOUR ? 0 : 1; ahead <= 7; ahead++) {
    if (OWNER_VISIT_DAYS.includes((((today + ahead) % 7) + 7) % 7)) return { here: false, inDays: ahead };
  }
  return { here: false, inDays: 7 };
}

export function goldLabel(amount: number): string {
  return `${Math.round(amount).toLocaleString("en-US")} Gold`;
}

export const MARKET_OWNER = { id: "marlowe", name: "Mr. Marlowe", guards: ["rocco", "dutch"] } as const;

export const OWNER_LINES = {
  hello: "So you're the one working Ray's old acres. Marlowe. I own the Market.",
  introduce: "I farm just up the road. I'd like to buy the Market from you.",
  price: `It's ${goldLabel(MARKET_PRICE)}. How will you pay? Cash outright, or pay me over time from a loan?`,
  loan: "Put something down and I'll take less interest. Nothing down is fine too. It's 25% on what you borrow, and every Gold you put down brings it lower.",
  short: "Come back when you've got it. I'm in town twice a week.",
  sold: "Pleasure doing business. It's yours. You won't be seeing me again.",
} as const;
