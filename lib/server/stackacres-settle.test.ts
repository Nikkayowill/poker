import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const { settleOwed, SETTLE_PAGE } = await import("./stackacres-settle");

/** An owed list as the database keeps it: paying removes an entry, failing leaves it in place. */
function ledger(size: number, broken: ReadonlySet<number>) {
  const owed = Array.from({ length: size }, (_, id) => id);
  return {
    owed,
    page: async (skip: number) => owed.slice(skip, skip + SETTLE_PAGE),
    pay: async (id: number) => {
      if (broken.has(id)) throw new Error("credit refused");
      owed.splice(owed.indexOf(id), 1);
    },
  };
}

describe("settleOwed", () => {
  it("pays receipts behind a full page that holds one that keeps failing", async () => {
    const list = ledger(SETTLE_PAGE * 2 + 3, new Set([0, SETTLE_PAGE + 1]));
    const failed = vi.fn();

    const result = await settleOwed(list.page, list.pay, failed);

    expect(result).toEqual({ found: SETTLE_PAGE * 2 + 3, paid: SETTLE_PAGE * 2 + 1, unpaid: 2 });
    expect(list.owed).toEqual([0, SETTLE_PAGE + 1]);
    expect(failed).toHaveBeenCalledTimes(2);
  });

  it("stops when every receipt in a full list fails", async () => {
    const list = ledger(SETTLE_PAGE, new Set(Array.from({ length: SETTLE_PAGE }, (_, id) => id)));

    const result = await settleOwed(list.page, list.pay, () => {});

    expect(result).toEqual({ found: SETTLE_PAGE, paid: 0, unpaid: SETTLE_PAGE });
  });
});
