# StackAcres save and transaction reliability

Audit of 30 December 2026, against `main` at `eac387b7`. What each system's verification stands at is in
[the matrix](stackacres-reliability-matrix.md). How to run the checks is in
[recovery testing](stackacres-recovery-testing.md). This is a record of one date.

## What already protects a farm

| Protection | Where |
|---|---|
| The server owns Gold, goods, clocks and outcomes. The screen's guess is replaced by the answer | `runner.ts`, `use-farm-actions.ts` |
| Each action has a key and runs once. The server keeps it 10 minutes; the browser resends for 8 | `stackacres-intent-store.ts`, `sent-actions.ts` |
| Sales and payouts empty their source and write a receipt in one transaction. Paying is separate and keyed on the receipt | `stackacres-sale-store.ts`, `stackacres-payout-store.ts` |
| Purchases refund once if the change isn't made. A nightly job refunds a debit a dead request stranded | `payments.ts`, `reconcile-stale-stakes` |
| Each save has a generation, so a tab holding a deleted farm is refused | `stackacres-save-slot-context.ts`, `delete_stackacres_save` |
| A farm with unpaid receipts cannot be deleted | `delete_stackacres_save` |
| Every answer carries a revision, and the screen drops older ones | `stackacres-revision-store.ts` |
| The offline copy is for looking only, keyed by save generation | `farm-response.ts` |

## Defects found and fixed

### A resend during a slow save counted as finished (serious)

The browser gives a request 12 seconds, then sends it again under the same key. If the first was still running,
the server answered with a farm read before the change and nothing said so. The screen treated that as done and
dropped the key. A player who saw no change and pressed again sent a new key, so a purchase could be made and
charged twice.

Reproduced in `stackacres-still-saving.test.ts`. The answer is now marked `stillSaving`. The browser asks
again, keeps the key and holds the leave. The hold lasts 2 minutes, so a request that died on the server cannot
block the player until the key expires.

This was found by reading the code and reproducing the server's answer. There is no report of it happening to a
player.

### A sale that could not be paid held up other payouts (serious)

The nightly job and opening a farm paid sales first and stopped if one failed, so recorded till, contract and
bus payouts stayed unpaid. Nothing was lost: the receipts stayed owed. The two are now settled separately.
Reproduced in `stackacres-payment-independence.test.ts`.

### A browser test failed about one run in ten

The pagehide test paused the page clock at a time already past. It now pauses a second ahead.

## Known and left alone

None of these was seen to lose Gold or goods. All come from reading the code and have no reproducing test.

| Risk | Effect | Suggested owner |
|---|---|---|
| A refused action whose answer is lost is recorded as finished, so the resend reports success | The farm shown is right and nothing is charged, but a caller may treat the press as done | Reliability |
| If raising the revision fails, the answer carries revision 0 and the screen drops it | The change shows only after the next read | Reliability |
| Closing the page sends what is ready to send. A swing or sowing still waiting on an earlier request is not sent | That press is lost; nothing is charged | Reliability |
| With more than 500 receipts owed, one that keeps failing stops the pass after the first page | Later receipts wait for the failing one | Reliability |
| Deleting a farm with a payment owed says only "Could not delete that farm." | The player isn't told why | UI |
| Deleting Farm 1 clears its once-only reward records, so a replacement can earn them again (5 new farms a day) | An economy question, not a save fault | Economy |

One browser test, "a confirmed refusal settles the queue", failed once waiting for its planting to be sent and
passed in every later run. The cause was not found.

## Records kept only on the device

Clearing the browser or changing phone loses these. Each is keyed to one farm unless said otherwise.

- The hunting journal and its personal bests.
- Fishing trip progress and the best fishing run. The fishing book itself follows the account.
- What townspeople remember of past talks. [#1053](https://github.com/Nikkayowill/poker/pull/1053) changes this.
- The first-days checklist.
- Key bindings, the seen map pointers and the passed-order mark, which are not per farm.

## Not verified

- The production database, its migration ledger and its cron settings were not read or touched.
- The SQL ran on Postgres 16 with stand-ins for Supabase. The store code that calls it through `supabase-js`
  has no test against a real database.
- `gold-ledger.db.test.ts` and `seated-tables.test.ts` need a local Supabase and were not run. Both are about
  app-wide tables.
- Deleting and remaking a farm in a browser: the in-memory server cannot delete.
- Signing out into another account in a browser.
- Browser specs other than save drain, launch checks and launch gates.
- Anything on a real phone.

## Recommendation

**Ready for controlled playtesting with documented limitations.** No loss of saved progress was found. The two
faults above are fixed and tested. The gaps that matter before a wider release are a run against a real Supabase
project, a farm delete and remake by hand, and a real phone closed in the middle of a save.
