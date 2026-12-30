# StackAcres recovery testing

## Commands

| Command | Covers | Needs |
|---|---|---|
| `pnpm test:acres` | Saves, resends, access, payments, stored names | Nothing |
| `pnpm test:acres:db` | Every StackAcres SQL test, on a database it creates and deletes | Postgres 16 binaries (`PGBIN`), Linux or macOS |
| `pnpm test:acres:integrity` | Interrupted saves, lost replies, double taps, access, in a browser | Playwright's Chromium |

`test:acres:db` applies every migration in order to plain Postgres, with
`scripts/stackacres-pg/supabase-stand-ins.sql` for what Supabase provides. It listens on a private socket and
takes no connection settings. A new migration that needs more of Supabase needs a stand-in there. To run the
tests against Docker instead, set `STACKACRES_PG_CONTAINER` to an empty `postgres:16` container (the schema
tests drop `public`, so give each file its own) or `STACKACRES_PG_MIGRATED_CONTAINER` to a disposable one with
every migration applied. Never point either at a database anyone uses.

A skipped suite is not a pass. `pnpm test` and CI skip all the SQL tests.

## How interruptions are simulated

- **Slow or lost reply:** `page.route` holds, aborts or replaces the answer in `stackacres-save-drain.spec.ts`.
- **A write that fails, or lands without saying so:** `vi.mock` wraps a store, as in
  `stackacres-lost-answers.test.ts`.
- **A request still running:** hold the action passed to `runStackAcresAction`, as in
  `stackacres-still-saving.test.ts`.
- **Time:** pass `now` to services. In a browser, `page.clock`.

Failure switches stay in tests. There are none in the app.

## Before a release

1. `pnpm test`, `pnpm test:acres:db`, `pnpm test:acres:integrity`.
2. On the live site with a test account: open two farms, delete one, remake it and check the other two and Gold.
3. On a real phone: buy something, lock the phone or close the browser at once, reopen and check Gold and the
   goods. Do the same with the network off.
4. Check that the last nightly `reconcile-stale-stakes` run succeeded.

## When a payment or purchase looks wrong

**Signs of a payment still owed:** the player sees "Your payout is saved and will be paid shortly.", or a delete
fails. The logs show `stackacres.payout_unfinished`, `stackacres.payout_failed`,
`stackacres.sale_payment_failed`, `stackacres.pending_payments_failed` or `cron.reconcile.payments_waiting`. An action the database
gave no answer to shows once per try: `stackacres.harvest_at_once_failed`, `stackacres.machine_collect_failed`,
`stackacres.land_swing_failed`, `stackacres.fish_land_failed`, `stackacres.meal_failed`,
`stackacres.silo_meal_failed`, `stackacres.machine_start_failed`, `stackacres.forage_pick_failed`,
`stackacres.watering_failed`, `stackacres.stocking_failed` or `stackacres.hunt_shot_failed`. Three in a row for one action means nobody knows whether it was saved. It was saved
whole or not at all, so the farm itself shows which.
`stackacres.materials_hold_failed` and `stackacres.materials_settle_failed` are the same for wood and stone set aside
for a purchase, and `cron.reconcile.materials_waiting` means the nightly job could not put some back.
A refund that is late shows as
`gold.orphan_refund_failed`, `cron.reconcile.orphan_pass_failed` or `cron.reconcile.duel_sweep_failed`.

**What recovers it, with no one acting:** opening the farm, the next collect or delivery, resending the same
sale, and the nightly job at 05:00 UTC.

**Safe to do:** read the logs; read `stackacres_sale_receipts` and `stackacres_payout_receipts` where `paid_at`
is null, and the matching `gold_ledger` rows.

**Needs a person:**

| Log | Meaning |
|---|---|
| `stackacres.harvest_credit_failed`, `item_refund_failed`, `feed_refund_failed` | Goods or feed are owed and nothing retries them. The log names the farm |
| `stackacres.undo_failed` | Goods paid into a step that failed may not be back. The log names only the error |
| `stackacres.confirm_failed` | A delivered purchase was not marked, so the nightly job will refund it |
| `stackacres.refund_failed` | The refund waits for the nightly job. Check that it ran |
| The same receipt failing night after night | Find why the credit is refused |

**Never:** edit `gold_balance`, set `paid_at` by hand, delete receipts, ledger rows or action keys, or reset a
save to clear an error. Each of these breaks the check that stops a second payment or hides what is owed.
