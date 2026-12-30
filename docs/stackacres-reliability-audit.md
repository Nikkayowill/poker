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

### The warning for an unconfirmed purchase was never shown (serious)

When a purchase failed and the server could not tell whether it had landed, the Gold stayed spent and the answer
was a 503 warning. The browser resends a 503, and the resend was answered as finished, so the screen showed success.
It is now a 500, which is shown. Reproduced in `stackacres-unconfirmed-purchase.test.ts`.

### A harvest could be shelved twice (serious)

Shelving a harvest, a machine's output or a swing's wood is tried three times. A try that landed without an answer
was tried again, and the goods went on the shelf a second or third time. Each credit now carries a key, and the
database shelves a key once (`credit_homestead_harvest_once`, a new migration). Until the migration is applied the
code uses the old function and behaves as before. Goods handed back after a failed action use the same key. Feed, water and energy handed back do not: feed is
retried without a key, water and energy are tried once. Reproduced in `stackacres-lost-answers.test.ts` and on Postgres.

### A harvest could clear the beds and lose the crop (serious)

A harvest settled each unit and then shelved the crop in separate writes. A server that died between them left the
beds cleared and the crop nowhere, with nothing logged. Found by reading the code; not seen to happen. The whole
harvest is now one database function (`harvest_homestead_units`, a second new migration): units and crop land
together or not at all, and a retry under the same key changes nothing. Until the migration is applied the code
uses the separate writes as before. Tested on Postgres, and against the old path for the same answer
(`stackacres-harvest-together.test.ts`). The path through `supabase-js` itself has not run against a real project.

Collecting a finished machine had the same gap and is closed the same way (`collect_homestead_machine`, a third
migration).

### Clearing land, fishing and feeding could take and not give (moderate)

Each took its energy, bait, straw or feed in one write and gave the goods, the fish or the meal in another. A server
that died between them kept the cost and gave nothing. A fish that landed without an answer also gave its bait and
energy back and let the same cast land another. Found by reading the code; not seen to happen. Each is now one
database function (`swing_homestead_land`, `land_homestead_fish`, `feed_homestead_unit`, all in a fourth migration),
with the same fallback until it is applied. A fish is keyed by its cast, so a cast lands one fish however often it
is sent. The Feed Silo feeds through the same function, and a Silo meal nobody can confirm stays on its daily count.
Tested on Postgres and against the old path (`stackacres-small-actions-at-once.test.ts`).

Even without the migration, a fish already in the bag no longer gives its energy back when reading the farm
afterwards fails.

### Machines, watering, foraging, shops and hunting had the same gap (moderate)

Starting a machine took its ingredients first and set it going second. Watering, picking a bush, stocking a shop and
settling a shot were split the same way. Each is now one database function, in a fifth migration
(`20261230134000`), with the same fallback until it is applied.

Wood and stone for a purchase are different, because the Gold is taken by its own function in between. They are now
set aside on a record (`homestead_held_goods`, a sixth migration, `20261230135000`) and the record is cleared when the
purchase lands. If the server dies halfway, the materials go back the next time the player opens their farms, or in
the nightly job, once the record is 15 minutes old. One narrow gap is left: if a purchase lands but every try at
clearing its record fails, those materials come back and the purchase was cheaper than it should have been.

Tested on Postgres, for lost answers in `stackacres-costs-at-once.test.ts`, and by running the farm, soil and barn
service tests a second time through these functions (`stackacres-service-at-once.test.ts`). The stand-in for the
functions there is in memory, so it checks the farm's code and not the SQL.

Still two writes, left because they are small: starting a hunt (energy, then the trail), a gym workout (energy, then
XP) and buying a hunting tag (the weekly count, then the tag).

### Smaller faults

- The nightly job paid no farm sales or payouts when the poker duel sweep or the refund scan failed first, and one
  refund that failed stopped the refunds after it.

- Closing the page dropped any press still waiting behind an earlier one. A destroyed page now sends them at once.
  The server may refuse one that lands early. Not tried on a real phone.

- With more than 500 receipts owed, one that kept failing stopped the pass, so newer ones waited on it.
- If raising the revision failed, the screen dropped a saved change until the next read.
- Deleting a farm with a payment owed said only "Could not delete that farm."

### A browser test failed about one run in ten

The pagehide test paused the page clock at a time already past. It now pauses a second ahead.

## Known and left alone

None of these was seen to lose Gold or goods. All come from reading the code and have no reproducing test.

| Risk | Effect | Suggested owner |
|---|---|---|
| What a remade farm should inherit from the deleted one has not been reviewed | An economy question, not a save fault | Economy |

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
