# StackAcres sprint review • 26 December 2026

Reviewed origin/main at 6b270b0e after PR #948. The original checkout was at 6da66820. This is a code and evidence review. No gameplay or production data changed.

## Assessment

The generation and receipt foundations have landed. Shared browser setup and removed legacy paths are concrete cleanup progress. Phase 1 still has release work in receipt retention, queued actions and reliable acceptance evidence. The tracker correctly leaves the first session and deterministic contract payout outstanding. Treat 1G as verification performed with unresolved failures.

## Findings in priority order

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

The tracker records five full-browser failures that passed alone. That establishes unresolved instability or interference. It does not establish a reliable complete pass. Capture the exact failures, first failure traces, server logs and current commit. The [CI workflow](../.github/workflows/ci.yml) runs types, lint, unit tests and a build, with no Playwright job or migrated Postgres setup. Green PR checks consequently do not close the browser and database gates.

## Progress since the earlier audit

- Tab-selected generation targets and stale-save return handling are present. The previous shared cookie target has been removed.
- Direct sales have keyed receipts and distinct payload conflict handling. Other major payout sources use receipts and settlement after failure.
- Reset invokes pending payment recovery. This improves the earlier implementation, subject to the backlog gap above.
- Shared tests/e2e/farm.ts now centralizes access, opening a farm, map positions and interaction. Commit 6da66820 changed 66 files with 252 insertions and 701 deletions.
- The reviewed four large files now total 20,620 lines, compared with 19,868 at the first audit. Authorized regional agriculture and kitchen changes expanded the scope. The cleanup commit reduced duplication, while total code size increased. Assess further cleanup through removed execution paths and clearer ownership rather than line counts alone.
- Regional agriculture and kitchen/backend work are already on main. Open PR #949 changes kitchen visuals and sound. PR #944 remains a draft. Neither is evidence that a complete fresh-player session has passed.

## Current verification

A focused run on this review commit passed 49 tests in seven files. The filter covered save-slot handling, direct sale receipts, other payout receipts, bus and board payouts, kitchen service and action retries. Unit fixtures use memory persistence or mocks. No full browser suite or live database verification was run here. There were no running database containers when checked.

Merged PR #948 has passing types/lint/unit tests, production build, static analysis, dependency checks and workflow checks. See [CI results](https://github.com/Nikkayowill/poker/pull/948/checks). These are prior CI results, not reruns made during this review. Migration application to production was not checked. Tracker notes are not a production ledger comparison.

## Recommended remaining sequence

1. Protect all unpaid receipts at the database reset boundary and drain recovery backlogs.
2. Unify queue draining for sleep and voluntary exit, then exercise interruption and resume.
3. Make contract and Farm Board acceptance scenarios deterministic.
4. Resolve the five full-run failures and obtain one uninterrupted browser pass on the same candidate, with intended development-clock checks enabled.
5. Complete fresh sessions on desktop and phone using ordinary funds, no teleport, granted materials or first-run bypass. Include first planting, watering, sleep, harvest, sale, reinvestment and reopening. Extend the walkthrough to a paid kitchen shift and regional ordering where the player can reach them.
6. Confirm required migrations against the production ledger before declaring the candidate ready.

Economy choices remain a separate recorded decision. The earlier audit's prices and progression assumptions predate the regional and kitchen changes. Recalculate those questions using the current implementation before asking for approval of the old numbers.
