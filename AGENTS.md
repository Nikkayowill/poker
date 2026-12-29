# StackChips — developer and agent guide

## Stack

StackChips (`stackchips.app`). Next.js 16 App Router, React 19, strict TypeScript, Supabase, Stripe, Sentry. Six-max server-authoritative Hold'em; memory persistence is the no-env fallback.

## Architecture

`browser UI -> app/api -> game engine -> server stores -> memory | Supabase`

- `app/`: pages, Node route handlers, global CSS imports.
- `components/`: client orchestration and lobby/table/profile/store UI.
- `lib/game/`: pure rules, timers, evaluator, snapshots, shared types.
- `lib/server/`: persistence, sessions, profiles, economy, admin; server-only.
- `lib/supabase/`: browser/auth and SSR clients.
- `supabase/migrations/`: ordered imperative schema/RLS/RPC history.
- `tests/e2e/`: Playwright flows; colocated `*.test.ts`: Vitest units.
- `public/`: shipped assets; `art/`: source masters.

Realtime is invalidation only: clients receive a version signal, then refetch a caller-filtered API snapshot. Clients send intents; the engine owns cards, bets, clocks, bots, pots, and payouts.

## Core entry points

- UI shell: `app/layout.tsx`, `app/page.tsx`, `components/poker-app.tsx` (with `components/app/`: keeping the
  table in sync, and account sign-in)
- Main views: `components/lobby/lobby.tsx`, `components/table/poker-table.tsx`
- Game HTTP: `app/api/games/route.ts`, `app/api/games/join/route.ts`, `app/api/games/[id]/{route,actions/route,advance/route}.ts`
- Rules/contracts: `lib/game/engine.ts` (dealing, betting, seating), `lib/game/bot-strategy.ts`,
  `lib/game/snapshot.ts` (what a client may see), `lib/game/types.ts`, `lib/game/evaluator.ts`
- Gold flows: `lib/server/table-gold.ts` and `paid-seat.ts` (cash tables), `lib/server/daily-wager-puzzle.ts` (Word Stack and
  Connections), `lib/server/staked-entry.ts` (who may stake against players)
- Lobby tables: `lib/server/seated-tables.ts`, shared by the heads-up, Sit & Go and cribbage stores;
  `lib/server/stake.ts` pays for the seats, and for every other wager
- Persistence: `lib/server/game-store.ts`, `lib/server/profile-store.ts`, `lib/server/supabase-admin.ts`
- Auth/session: `proxy.ts` (runs before every request), `lib/server/session.ts`, `lib/auth/client.ts`
- Realtime: `lib/game/table-channel.ts`, `components/app/use-table-sync.ts`
- Schema/config: `supabase/migrations/`, `supabase/config.toml`, `.env.example`
- Styling: `app/globals.css`; numbered imports are cascade order.
- Ops/docs: `next.config.ts`, `vercel.json`, `docs/`. Sentry runs in the browser only (`instrumentation-client.ts`);
  server errors go to the Vercel logs through `console.error`
- Password changes: `app/api/auth/password/route.ts` also gives the player a new session token, which signs out other devices
- Work after a response: `lib/server/after-response.ts`, never an un-awaited promise, which Vercel can freeze

## Guardrails

- Keep game mutation server-side; never trust client cards, balances, clocks, or winners.
- Keep `GET /api/games/[id]` read-only; writes use optimistic version checks.
- Never expose `SUPABASE_SERVICE_ROLE_KEY`; preserve RLS and filtered snapshots.
- Add a new migration; do not rewrite deployed migration history.
- Preserve numbered CSS import order. Add regression tests for rule/layout changes.
- Treat `river_*` cookies/module names and Sentry slugs as legacy compatibility IDs, not branding; migrate deliberately.
- Do not touch unrelated user changes; `.claude/` may be locally untracked.

## Hard rule: no destructive git, and Codex gets its own worktree

This applies to every sub-agent and every Codex CLI run, with no exceptions and no "just this once".

- Never run `git restore`, `git reset --hard`, `git checkout -- <path>` or `git clean` (any flags). Never delete or
  overwrite files you did not create to get back to a clean tree either (`rm`, `cp` from `git show`, and so on).
- Changes in files outside your allowed list are not yours to undo. Leave them and say so in your report.
- Codex CLI always runs in its own isolated git worktree on its own branch, never in a worktree where someone else
  has uncommitted work: `git worktree add .claude/worktrees/<name> -b <branch> origin/main`, then
  `codex exec -C <that worktree>`. The person who started it reviews the diff and merges that branch.

## Multi-agent git safety

- Always work in an isolated `git worktree` on a feature branch off `origin/main`.
- If `origin/main` advances while you are working: commit your current changes first, then run
  `git fetch origin && git rebase origin/main` and resolve any conflicts before pushing. Fetch again right before
  you push or open a PR.
- The destructive-git ban above covers `git checkout -- .` too.

## Commands

`pnpm dev` · `pnpm test` · `pnpm test:e2e` · `pnpm lint` · `pnpm build`

`npm run test:db` checks the table stores and the Gold ledger against real Postgres. Run `supabase start`, then set
`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` and `SUPABASE_SERVICE_ROLE_KEY` from
`supabase status`. It writes to that database, so never point it at production.

## Launch sprints

StackAcres launch work is tracked in `docs/stackacres-sprints.md`. Read it first and update it in the
same PR as the work. `docs/stackacres-architecture.md` says where the farm's code lives; keep it true when
files move.

For StackAcres, use focused unit tests for changed rules and `pnpm test:acres` for saves, access and payments. Budget five minutes for routine local checks. Kayo tests gameplay and layout manually. Do not run the full browser suite or make it a PR requirement. Use focused browser or disposable database tests when changes risk data loss, privacy, payments or similarly serious failures. See the sprint tracker for commands.

## Things that are not obvious

- A newcomer never folds a live bot while someone else is playing (`openSeat` in `lib/game/engine.ts`): friends used
  it to win pots for free. They take a folded seat, get a fresh deal if the lone player has not acted, or wait.
- Bot lifecycle: `setupHand` releases busted seats and refills the table to
  `TABLE_FUNDED_FLOOR` (6). A healthy bot that leaves by choice is replaced
  after a delay, so the table is not always full. Override with
  `RIVER_TABLE_FUNDED_FLOOR` (tests only).
- Bot identity rotates on every release path and is persisted as
  `Seat.botIdentity`, an index into the pool in `lib/game/bot-identities.ts`.
  It must stay persisted: deriving it on load would revert a rotation. Identities
  are seeded from `id:handNumber:position`, never `Math.random()`, because two
  writers race the same seat and must compute the same answer.
- A bot's `personality` and `bluffStreak` are server-only. `toSnapshot` strips
  them; keep it that way.
- There is no "AI" badge on the felt. The disclosure is in the Terms of Service.
  Bumping the terms version re-prompts every player.
- Turn clocks do not tick through React. `components/table/use-fuse.ts` writes
  `--fuse-duration`/`--fuse-delay` once per turn and CSS animates them.
- Eight-max is not supported: `SEAT_COUNT` is 6 and the database constrains
  `cash_game_sessions.seat_number` to 1–6. The geometry already handles eight.
- Completed hands are archived (`lib/server/hand-archive-store.ts`) but nothing reads them back. Blocking a player
  (`/api/friends/blocks`) is built on the server with no UI yet.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
