# StackAcres sprint review • 26 December 2026

## PR #950 outcome

- Payment recovery now drains all pages. A database guard blocks reset while a sale or payout remains unpaid. Sleep and exit wait for queued farm actions. Resume retries uncertain requests with the original keys.
- Contract and Farm Board checks now use eligible fixtures restricted to the admin-authorized development memory server.
- Earlier validation recorded 7,271 passing unit tests in CI and 67 passing database cases on disposable Postgres. All four save-interruption checks passed, along with delayed watering and deterministic payout checks. No production migration was applied.
- The earlier browser run recorded 123 passes, two failures and four skips. Both first-day walkthroughs passed before retiring that automation. Tree, bakery and updated gate checks passed on focused reruns. A later batch timed out on bush movement and restaurant service. Those scenarios remain unverified and are for manual follow-up.

Follow the [current verification plan](stackacres-sprints.md#verification-for-stackacres). Check the production migration ledger before deployment. Economy decisions remain open.

## Original findings before PR #950

Reviewed origin/main at 6b270b0e after PR #948. The findings below describe that earlier revision.

### P1 • Deletion can erase a backlog of unpaid receipts

The delete route calls both recovery helpers before resetting a farm. Each helper fetches at most 500 rows and returns success if those rows pay. It neither drains the next page nor checks for more. A farm with 501 unpaid receipts in either table can therefore pay 500 and then delete the remaining obligation. Slot 1 resets delete receipt rows by table prefix. Secondary profiles delete them through a cascade.

References include [delete route](../app/api/stackacres/save-slots/delete/route.ts#L23), [sales recovery](../lib/server/stackacres-sale-store.ts#L121), [other payouts](../lib/server/stackacres-payout-store.ts#L220), [reset](../supabase/migrations/20261225173053_drop_stackacres_farm_showcase.sql#L32) and [receipt foreign key](../supabase/migrations/20261225162731_stackacres_payout_receipts.sql#L8). The existing [contract SQL case](../lib/server/stackacres-payout.sql.test.ts#L165) expects a newly recorded receipt to disappear during reset without paying it.

This is established from the code paths and existing assertion. A 501-row end-to-end reproduction was not run. Production occurrence is unknown. Recovery and deletion are also separate transactions. Make the database refuse reset while unpaid receipts exist under the slot lock. Drain or explicitly report further pages, then retry deletion. Do not rely solely on the preflight recovery call. Cover all three saves, zero-net receipts, 501 receipts and a payment failure on the second page. Update the SQL test to require preservation of an unpaid obligation.

### P1 • Sleep and voluntary exit still lack one complete action drain

[Sleep](../components/arcade/stackacres/stackacres-farm.tsx#L3208) flushes batchWindows and waits on unanswered. [Sow runs](../components/arcade/stackacres/stackacres-farm.tsx#L4217) remain in a separate 200 ms timer until act is invoked. They are absent from unanswered until then. Sleep does not explicitly flush that queue before its snapshot of pending promises.

[Voluntary leave](../components/arcade/stackacres/stackacres-farm.tsx#L6157) returns to the title immediately. Cleanup flushes the [tool batch](../components/arcade/stackacres/stackacres-farm.tsx#L3030) and sow run, but does not await their results. Another save can open while those requests finish. Save targeting reduces cross-save risk, but cannot show the result of an abandoned request.

The visibility handler refreshes on return. It does not flush the queue before suspension, and action fetches do not request keepalive. This is a timing risk found in code. No lost planting was reproduced in this review. Implement one drain shared by sleep and voluntary leave. Explicitly flush sowing and tools, settle dependencies and show unresolved errors before navigation. On background and resume, recover or report pending work. Test a sow held before the timer fires, delayed water and an action that fails during exit. Forced termination needs a defined recovery policy because asynchronous cleanup may never finish.

### P2 • Acceptance coverage remains conditional

[Contract launch check](../tests/e2e/stackacres-launch-checks.spec.ts#L153) still skips for an unsuitable random order. Farm Board's [gate](../tests/e2e/stackacres-launch-gates.spec.ts#L172) also skips if twelve farms produce no gathering chore. Seed or inject fixed eligible fixtures. Keep natural order generation tested independently.
