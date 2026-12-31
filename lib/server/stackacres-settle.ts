import "server-only";

export const SETTLE_PAGE = 500;

/**
 * Pays owed receipts a page at a time, oldest first. A receipt that fails stays owed and is stepped over, so one that
 * keeps failing never hides the ones behind it. `page` returns up to SETTLE_PAGE owed receipts after skipping the
 * first `skip`.
 */
export async function settleOwed<T>(
  page: (skip: number) => Promise<readonly T[]>,
  pay: (receipt: T) => Promise<void>,
  failed: (receipt: T, error: unknown) => void,
): Promise<{ found: number; paid: number; unpaid: number }> {
  let found = 0;
  let unpaid = 0;
  for (;;) {
    // Paid receipts drop out of the list, so only the failed ones are still ahead of the next page.
    const owed = await page(unpaid);
    for (const receipt of owed) {
      try {
        await pay(receipt);
      } catch (error) {
        unpaid += 1;
        failed(receipt, error);
      }
    }
    found += owed.length;
    if (owed.length < SETTLE_PAGE) return { found, paid: found - unpaid, unpaid };
  }
}
