# StackAcres reliability matrix

As of 30 December 2026. Update it when you verify or change something. A row is only as good as its last run.

- **Yes**: tests of the behaviour ran and passed.
- **Part**: only some of the behaviour; the note says which.
- **No**: not tested at that level.

"Memory" is the unit suite on the in-memory stores (`pnpm test`). "Postgres" is the SQL functions on a migrated
local database (`pnpm test:acres:db`), not the app talking to Supabase. "Browser" is the save drain, launch
checks and launch gates specs (`pnpm test:acres:integrity`). No row has been verified on a real phone.

| Player progress | Scope | Stored in | Memory | Postgres | Browser | Note |
|---|---|---|---|---|---|---|
| Choosing and keeping separate saves | Account, 3 farms | `stackacres_save_slots` | Yes | Yes | No | |
| Deleting and remaking a save | One farm | `delete_stackacres_save` | No | Yes | No | Memory mode cannot delete |
| Gold charges, refunds, nightly sweep | Account | `gold_ledger` | Yes | Yes | Part | Browser: refusals and one-time charges |
| Crop planting | Farm | `homestead_units`, seed stock | Yes | Yes | Yes | |
| Harvest and goods | Farm | `homestead_processing_inventory` | Yes | Yes | Part | Browser: double-tapped harvest |
| Trees, stone and land swings | Farm | node tables, energy, skills | Yes | Yes | No | |
| Landing a fish | Farm | `homestead_processing_inventory`, skills | Yes | Yes | No | |
| Feeding, by hand and by the Silo | Farm | `homestead_units`, feed, inventory | Yes | Yes | No | Postgres: the meal, not the Silo's daily count |
| Machines and processing | Farm | `homestead_machines` | Yes | Yes | Yes | Postgres: starting, collecting. Browser: the Mill |
| Buying and tending animals | Farm | `homestead_units` | Yes | No | Yes | |
| Names, bloodlines, retirement | Farm | `homestead_herd_book` | Yes | Part | No | Postgres: visiting sires and fair ribbons |
| House furniture | Farm | `homestead_house` | Yes | Part | No | Postgres: cleared by a delete only |
| Movable buildings and yard pieces | Farm | `empire_buildings` | Yes | Part | No | Postgres: cleared by a delete only |
| Direct sales | Farm and account | sale receipts | Yes | Yes | Yes | |
| Tills, contracts, livestock, bus, board | Farm and account | payout receipts | Yes | Yes | Part | Browser: contract and board |
| Payments left owed | Account | receipts | Yes | Yes | No | |
| Resends and lost answers | Farm | `homestead_action_keys` | Yes | Part | Yes | Postgres: claiming a key |
| Business ownership, staff, stock | Farm | venue, market and lounge tables | Yes | Part | No | Postgres: stocking, emptying tills, one job per worker |
| Restaurant and bakery records | Farm | venue row | Yes | No | No | |
| Fishing book | Farm, any device | `homestead_fishing_book` | Yes | No | No | |
| Fish log | Farm | `homestead_fish_log` | Yes | No | No | |
| Hunting journal | Farm, this device | browser storage | Part | n/a | No | Rules tested, storage not |
| Friendships and gifts | Farm | `homestead_friendship` | Part | No | No | Rules tested; no test drives the gift action. One gift per UTC day, not per farm day |
| Community repairs and Influence | Farm | revival and influence tables | Yes | Part | No | Postgres: Influence from payouts |
| Older farms' stored names | Farm | several | Yes | n/a | No | `saved-names.test.ts` |
| Account progression outside the farm | Account | app tables | No | No | No | Outside this audit |
