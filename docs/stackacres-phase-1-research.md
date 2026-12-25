# StackAcres Phase 1 investigation

24 December 2026 • origin/main 8793ac87 • local findings only

**Hold public release until saves and sale recovery are safe.** The first change should protect replacement farms from old requests. Then enforce that same identity on every visit, including queued actions. Keep the current game rules, server authority and shared Gold balance.

## Evidence

| Priority | Finding | Evidence and scope |
|---|---|---|
| P0 | A stale delete can erase a replacement farm | Reproduced on PostgreSQL 16 for slots 1 and 2. The original and replacement each reached revision 1. Replaying the first deletion parameters returned success and reset the replacement. Slot 2 even had a different farm UUID. [Delete request](../app/api/stackacres/save-slots/delete/route.ts#L10) sends only slot and expected revision. [Database comparison](../supabase/migrations/20261221105707_stackacres_slot_one_cleared.sql#L55) cannot tell those saves apart. |
| P0 | Slot 1 retains buildings and grocery after deletion | Reproduced on PostgreSQL 16. One inventory row became zero, one barn and one grocery remained. The [reset loop](../supabase/migrations/20261220222939_stackacres_save_slots.sql#L151) selects tables by prefix and skips empire_buildings and empire_grocery. Slot 1 retains the profile, so profile deletion cascades never run there. |
| P0 | Two tabs can send an action to the wrong farm | Earlier Chromium API reproduction on the same commit sent the starter claim in tab A after B selected slot 2. Farm 2 got all three seeds. [Selection](../app/api/stackacres/save-slots/select/route.ts#L29) changes a shared cookie and [actions](../app/api/stackacres/actions/route.ts#L875) use it at send time. This concerns one player's saves. |
| P1 | A late playtime ping can make a cleared slot look occupied | Reproduced the [touch update](../lib/server/stackacres-save-slot-store.ts#L146) in SQL after reset. The clear flag stayed true but last_played_at became non-null. The [list reader](../lib/server/stackacres-save-slot-store.ts#L59) then classifies it as occupied. This did not restore erased inventory. |
| P0 | A sale can consume goods without a recoverable payment, or run twice after a lost answer | Code finding. [Sale](../lib/server/stackacres-service.ts#L7756) debits inventory, nets upkeep, credits with a new UUID, then builds a view. [Retry](../lib/server/stackacres-service.ts#L1635) is limited to three attempts inside one invocation. [Action wrapper](../lib/server/stackacres-service.ts#L2022) releases the key on any throw, even after a successful credit followed by a failed view. A replay with enough remaining inventory could sell again. No financial loss was observed. |

### Reproduce the database findings

The investigation used the stub profile schema and seven migration files from [the atomic commit fixture](../lib/server/stackacres-atomic-commit.sql.test.ts#L44), plus migrations 20260926025010, 20260926153050, 20261207014955, 20261213120100, 20261213140000 and 20261215020000 in timestamp order. Both probes ran in transactions rolled back in a disposable container with networking disabled. This was a focused migration fixture. Live Supabase and the full migration chain were outside this check.

1. With an existing slot 1, seed one barn, grocery and inventory row. Call reset_stackacres_save_slot_if_unchanged at revision zero. Confirm the return includes was_reset. Count each table by profile. Apply the same timestamp update as touchStackAcresSaveSlot and re-read the flag and timestamp.
2. For slots 1 and 2 separately, activate Original, bump the farm revision once, list the save and retain the deletion arguments. Delete it. Activate Replacement and bump once. Replay the retained arguments. Both replays returned ok=true, farm_revision=1 and was_reset=true. The current [SQL test](../lib/server/stackacres-atomic-commit.sql.test.ts#L148) covers differing revisions within one farm. Add equal revisions across generations to that fixture. Memory mode [does not implement deletion](../lib/server/stackacres-save-slot-store.ts#L179).

## Work in dependency order

### 1. Fix reset and save identity together

- Add a generation ID to the existing save mapping through a new migration. Preserve active saves on backfill. Generate a new ID when a farm is replaced, including slot 1. Opening the same farm twice must preserve it. A revision orders writes within a generation. An owner or slot alone cannot identify a generation.
- List and select should return the server-derived generation. Require the list's generation and revision on delete. Compare both with the row locked. Reject missing or outdated values with a refresh instruction. A stale selection must never silently create a replacement. Preserve intentional creation of a named empty save.
- Give the cleared state one meaning. Explicitly clear the flag on activation. Reject reads, actions and playtime against a cleared generation. Remove the unconditional slot 1 shortcut where it skips validation. Include both empire tables in the reset and add a schema coverage check for farm-owned tables. Preserve account purchases, Gold, wardrobe ownership and other saves.
- Check stale writes at the mutation boundary. A request verified before a reset can still arrive at the database afterward. Serialize reset with writes to that generation or reject mismatches in the write transaction. Keep lock order consistent. Test both arrival orders. A route-only precheck cannot close that race.

### 2. Consolidate requests and recovery

| Surface | Current path | Cleanup |
|---|---|---|
| Play and farm refresh | [Title](../components/arcade/stackacres/stackacres-play-screen.tsx#L113) passes a number, [refresh](../components/arcade/stackacres/stackacres-farm.tsx#L2051) reads without it | Capture an immutable visit identity at selection. One small farm request helper should send it, including the direct begin-day call. |
| Actions and retries | [Action sender](../components/arcade/stackacres/stackacres-farm.tsx#L2439) holds the intent key while the cookie can change | Freeze the target before queueing and reuse it for every attempt. Resolve ownership using the authenticated player and existing request scope. Never accept an arbitrary farm profile ID as authority. Retire the cookie as a write target. Old tabs should reload on a missing target. |
| Wardrobe and playtime | [Wardrobe](../app/api/stackacres/wardrobe/route.ts#L31) uses farm unlocks alongside player cosmetics. [Playtime](../app/api/stackacres/playtime/route.ts#L29) touches a save | Share one server resolver for these and for reads and actions. Preserve account-wide settings and keep the playtime heartbeat separate from actual saves. |
| Responses and local cache | [Revision filter](../components/arcade/stackacres/stackacres-farm.tsx#L1811) can reject a response while the caller still [caches it](../components/arcade/stackacres/stackacres-farm.tsx#L2519). The last-profile pointer uses only slot number. | Accept the matching visit and revision before updating screen or cache. Scope cache by owner and generation, invalidate on delete and prevent fallback to unrelated cached data. Keep cached views read-only. |
| Sleep, title return and backgrounding | [Sleep](../components/arcade/stackacres/stackacres-farm.tsx#L3104) flushes batch windows. [Sow runs](../components/arcade/stackacres/stackacres-farm.tsx#L4062) use another timer. [Title return](../components/arcade/stackacres/stackacres-farm.tsx#L5039) remounts immediately. | Use one drain operation for both queues before sleep or voluntary exit. Wait for dependencies and surface unresolved writes. Refresh on resume. Treat forced shutdown separately because asynchronous cleanup may never complete. |

Deploy the migration before dependent clients. Exercise old open tabs against the new handler before enabling strict validation. Retire duplicate parsing and transitional fallbacks once the cutover is complete.

### 3. Make the sale itself replayable

Use the existing ledger and transaction patterns. Avoid a second wallet, a global retry queue or an economy redesign. Gold enters through the server-priced sale and leaves through any outstanding land upkeep. Basic actions keep their current costs.

1. Require a stable key for each sale. Scope the receipt to the owner, farm generation and key. Compare the validated buyer, item and quantity on replay. Different payloads using that key must conflict. Maintain the same target and key through retries.
2. In one service-only database function validate the active mapping, consume stock conditionally, apply upkeep once, credit the correct shared wallet via the existing ledger and persist the sale outcome. Keep prices and fees server-derived. Roll back on failure. Include zero-net and unlimited-Gold cases, which cannot rely on a positive credit row as proof. Preserve row-level security and restrict execution to the service role. Mirror the contract in memory.
3. Return gross, upkeep and net in the same result. The [buyer sheet](../components/arcade/stackacres/town-buyer-sheet.tsx#L72) currently reports gross even when the wallet receives less. Return the result directly to the initiating call and retire the shared [lastProcessing handoff](../components/arcade/stackacres/stackacres-farm.tsx#L3929) where its remaining callers permit.
4. Commit before building the response view. If the read fails, replay the committed outcome and fetch a fresh view. Keep the generic [intent guard](../lib/server/stackacres-intent-store.ts#L88) for short duplicate suppression. Its ten-minute expiry, best-effort completion and missing or expired twin branches cannot establish durable settlement. The [in-flight branch](../lib/server/stackacres-service.ts#L2015) currently returns a snapshot without a completed sale. Report a pending result until the original settles. Do not treat any HTTP response as proof the mutation was refused.
5. Review the five other [payout call sites](../lib/server/stackacres-service.ts#L4564) for the same gap. Lounge and grocery clear their tills before paying, livestock removes animals, vat or cellar collects a manifest and a contract closes before credit. Stable identifiers help deduplicate a retry but do not initiate recovery. The lounge uses farm ID and version, which can repeat after resetting slot 1. Scope reusable IDs to the generation. Prioritize direct sales and prove the pattern before extending it. The debit reconciliation sweep does not restore missing sale credits.

**Required failure checks** include losing the connection before commit, after commit and during the view read. Start with enough inventory for two sales and send the same key twice concurrently and after expiry. Assert one inventory reduction, one upkeep charge, one net credit and the same receipt. Repeat on a secondary save and verify the owner wallet. A changed quantity with the same key must leave every balance unchanged. With distinct keys both legitimate sales should succeed if funded.

### 4. Reduce duplication as each failing scenario is repaired

The repository contains 46 StackAcres Playwright specs. A literal search found the admin secret fixture in 46, access setup in 44, the slot 1 button in 40, the welcome bypass in 35 and world-to-screen conversion in 20. These are overlap counts. [Existing fixtures](../tests/e2e/fixtures.ts#L84) already support weather-specific admission. Extend those helpers with explicit options for normal first run, admission, save selection and map interaction. Keep the real first-run and denied-access tests independent of convenience defaults.

- Derive doors from current map exits. The barn target (640, 278) is repeated in house, harvest and shop-locks. Reuse the [Country Road test](../tests/e2e/stackacres-transit.spec.ts#L95) for real travel and keep the city spec focused on grocery entry, exit and rendering. The prior diagnostic passed at (560, 406).
- Use a valid grass tile selected by current map rules and assert a bed exists before posting. Both no-snapback checks previously stopped in setup. Keep their delayed-response assertions intact. Replace both 11-minute wheat waits in [launch checks](../tests/e2e/stackacres-launch-checks.spec.ts#L163) with growing days from the catalogue and clock. Seed a deterministic eligible contract in the fixture so that payout evidence cannot depend on a random order.
- Separate the wallet test from the hen test. Use a seed purchase to check Gold. Exercise the actual fenced coop requirement in the livestock setup. Fail on a rejected setup request before proceeding to the UI.
- Add two-tab tests with independent selected saves in one browser context, interrupted hoe → sow → water, return to title during a queued sow, background and resume, stale cache responses, cleared-slot pings and delete/recreate. Keep SQL reset cases in the existing database fixture. Run the current browser timeouts before interpreting timing failures.

The farm screen, server service, store and action route total 19,868 lines. Avoid a broad split. Remove duplicate cookie readers, independent cache writes, overlapping queue flushes, stale payer counts and obsolete test setup as their replacements land. Preserve the optimistic action engine, version checks, server validation and the typed view-key guard. Measure simplification by removed paths and regression coverage.

## Release evidence still needed

- No cross-save writes, stale deletes or inherited farm assets after all three slots are reopened. Other saves, wallet and player-owned cosmetics remain intact.
- Every accepted sale survives a failed response with exactly one receipt. Failed transactions preserve inventory, upkeep and Gold.
- The repaired scenarios reach their assertions with no unexpected skips. Repeat against production-like migrations and test touch-device interruption and return. The prior browser checks used memory persistence.
- Record the tested commit and failures. The research pass added no gameplay, changed no deployed schema and did not rerun the full suites.
