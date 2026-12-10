import { describe, expect, it } from "vitest";
import {
  ownerVisit,
  DOWN_PAYMENT_CHOICES,
  LOAN_RATE_AT_ZERO_DOWN,
  LOAN_TILL_SHARE,
  MARKET_PRICE,
  OWNER_LINES,
  goldLabel,
  isLoanDown,
  loanTerms,
  ownerIsInTown,
  payoff,
  splitTill,
} from "./market-deal";

describe("the loan", () => {
  it("costs 25% on all of it with nothing down", () => {
    expect(loanTerms(0)).toMatchObject({ down: 0, borrowed: 100_000, interest: 25_000, owed: 125_000 });
    expect(loanTerms(0).rate).toBe(LOAN_RATE_AT_ZERO_DOWN);
  });

  it("takes less interest the more is put down", () => {
    expect(loanTerms(50_000)).toMatchObject({ borrowed: 50_000, interest: 6_250, owed: 56_250 });
    expect(loanTerms(90_000)).toMatchObject({ borrowed: 10_000, interest: 250, owed: 10_250 });
    const owed = DOWN_PAYMENT_CHOICES.map((down) => loanTerms(down).owed);
    expect([...owed].sort((a, b) => b - a)).toEqual(owed);
  });

  it("always costs the player less in total the more they put down, down payment included", () => {
    const total = (down: number) => down + loanTerms(down).owed;
    for (let i = 1; i < DOWN_PAYMENT_CHOICES.length; i += 1) {
      expect(total(DOWN_PAYMENT_CHOICES[i])).toBeLessThan(total(DOWN_PAYMENT_CHOICES[i - 1]));
    }
    // And borrowing is never cheaper than paying cash.
    for (const down of DOWN_PAYMENT_CHOICES) expect(total(down)).toBeGreaterThanOrEqual(MARKET_PRICE);
  });

  it("refuses a down payment it cannot lend on", () => {
    for (const bad of [-1, 0.5, MARKET_PRICE, MARKET_PRICE + 1, Number.NaN]) {
      expect(isLoanDown(bad)).toBe(false);
      expect(() => loanTerms(bad)).toThrow();
    }
    expect(isLoanDown(MARKET_PRICE - 1)).toBe(true);
  });

  it("is a whole number of Gold whatever is put down", () => {
    for (const down of [0, 1, 999, 12_345, 99_999]) {
      const terms = loanTerms(down);
      expect(Number.isInteger(terms.owed)).toBe(true);
      expect(terms.owed).toBe(terms.borrowed + terms.interest);
    }
  });
});

describe("what the till pays toward it", () => {
  it("sends its share of the takings to the loan and leaves the rest with the player", () => {
    const share = (takings: number) => Math.floor(takings * LOAN_TILL_SHARE);
    expect(splitTill(1_000, 50_000)).toEqual({ toLoan: share(1_000), toPlayer: 1_000 - share(1_000) });
    expect(splitTill(999, 50_000)).toEqual({ toLoan: share(999), toPlayer: 999 - share(999) });
    expect(LOAN_TILL_SHARE).toBeGreaterThan(0);
    expect(LOAN_TILL_SHARE).toBeLessThan(1);
  });

  it("never pays more than is owed, and pays nothing once it is cleared", () => {
    expect(splitTill(10_000, 100)).toEqual({ toLoan: 100, toPlayer: 9_900 });
    expect(splitTill(10_000, 0)).toEqual({ toLoan: 0, toPlayer: 10_000 });
  });

  it("makes no Gold and loses none", () => {
    for (const takings of [0, 1, 3, 77, 1_001, 90_000]) {
      for (const owed of [0, 5, 400, 56_250]) {
        const { toLoan, toPlayer } = splitTill(takings, owed);
        expect(toLoan + toPlayer).toBe(takings);
        expect(toLoan).toBeGreaterThanOrEqual(0);
        expect(toPlayer).toBeGreaterThanOrEqual(0);
      }
    }
  });

  it("pays a wallet payment down by what was asked, to no more than is owed", () => {
    expect(payoff(5_000, 2_000)).toBe(2_000);
    expect(payoff(5_000, 9_000)).toBe(5_000);
    expect(payoff(0, 100)).toBe(0);
    expect(payoff(5_000, -5)).toBe(0);
  });
});

describe("when the owner is in town", () => {
  it("is twice a week, on the same two days, in the middle of the day", () => {
    const days = [0, 1, 2, 3, 4, 5, 6].filter((day) => ownerIsInTown(day, 12));
    expect(days).toHaveLength(2);
    expect(ownerIsInTown(2, 12)).toBe(true);
    expect(ownerIsInTown(9, 12)).toBe(true);
    expect(ownerIsInTown(2, 8)).toBe(false);
    expect(ownerIsInTown(2, 16)).toBe(false);
    expect(ownerIsInTown(3, 12)).toBe(false);
  });
});

describe("what he says", () => {
  it("names the price and the way to pay, and keeps the plain words plain", () => {
    expect(OWNER_LINES.price).toContain("100,000 Gold");
    expect(OWNER_LINES.price).toContain("Cash outright");
    expect(OWNER_LINES.price).toContain("loan");
    expect(goldLabel(56_250)).toBe("56,250 Gold");
    for (const line of Object.values(OWNER_LINES)) expect(line).not.toMatch(/—/);
  });
});

describe("when the owner is next about", () => {
  it("says he is here on his days between ten and three", () => {
    expect(ownerVisit(2, 11)).toEqual({ here: true, until: 15 });
    expect(ownerVisit(5, 10)).toEqual({ here: true, until: 15 });
  });

  it("counts whole days to the next visit, today included while it is still to come", () => {
    expect(ownerVisit(2, 8)).toEqual({ here: false, inDays: 0 });
    expect(ownerVisit(2, 16)).toEqual({ here: false, inDays: 3 });
    expect(ownerVisit(6, 12)).toEqual({ here: false, inDays: 3 });
    expect(ownerVisit(1, 12)).toEqual({ here: false, inDays: 1 });
  });
});
