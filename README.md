# StackChips

A free-to-play mobile arcade at `stackchips.app` — Texas Hold'em is the
flagship table, but the app is a whole floor of games built around one
server-authoritative engine and one shared Gold economy.

A Next.js/React/Supabase app where **the server is the only authority**.
Every game, staked or not, follows the same shape: the browser sends
intents, a rules engine in `lib/` owns all outcomes, and Supabase Realtime
only signals that something changed so clients refetch a filtered snapshot.
It is immediately playable with server-controlled bots and falls back to an
in-memory store when Supabase credentials are absent.

## What's in this repo

Three games share one codebase, one login and one Gold balance.

- **StackChips** is the main app at `stackchips.app`. Poker, Cribbage, duels and
  the puzzle games all live here. The rest of this README is mostly about it.
- **StackAcres** is a farming game inside StackChips. You earn Gold by
  playing the other games, then spend it on land, buildings and animals. The farm keeps working
  while you're away and pays Gold back. Before you change
  anything about its economy or progression, read
  `docs/stackacres-direction.md`. To find your way around its code, start with
  `docs/stackacres-architecture.md`.
- **StackDead** is a zombie survival shooter you can play solo or with friends.
  It opens from the lobby and runs at `/stackdead`.

### Where each one lives

| | Rules and server logic | UI and art |
| --- | --- | --- |
| StackChips | `lib/game/`, `lib/pvp/`, `lib/cribbage/`, `lib/arcade/`, `lib/server/` | `components/lobby/`, `components/table/`, `components/pvp/`, `components/cribbage/`, `components/arcade/` |
| StackAcres | `lib/stackacres/`, `lib/server/stackacres/`, `lib/server/stackacres-*`, `app/api/stackacres/` | `components/arcade/stackacres/`, `components/arcade/stackacres-td/`, `lib/stackacres-td/` |
| StackDead | `lib/stackdead/` | `components/stackdead/` |

### Names that look wrong but aren't

- **`stackacres-td`**: "td" means top-down. That folder draws the farm map
  (camera, daylight, crops). It has nothing to do with tower defense.
- **Homestead** is StackAcres' old name. Nearly all of its database tables are still
  called `homestead_*` on purpose, so don't rename them.
- **`river_*`** cookies and module names are from an earlier version of the app.
  They're still in use, so leave them alone.
- If your checkout folder is called `PokerGame`, that's a leftover from when
  the app was only poker. The app is StackChips.

## What's on the floor (StackChips)

- **Texas Hold'em** — six-max cash tables, Heads-Up 1v1 duels, and Sit & Go
  tournaments (6-max, human-only, winner-take-all, escalating blinds).
- **Cribbage** — a 3-4 player free-for-all table, human-only.
- **PvP duels** — Chess, Checkers, Othello, Mancala, Liar's Dice, Trivia
  Showdown and Word Race. Winner takes the pot, no rake; either player can
  wager any amount at or above the duel floor. `lib/pvp/registry.ts` is the list.
- **Ante Up** — Word Stack and Connections (one board a day: the shared puzzle
  free, or a private one for a wager), plus solo puzzles such as Sudoku, Memory Match, Minesweeper
  and Nonogram (unlimited wager-or-free replay).
- **Brain games** — Sequence Recall, Quick Math, Pattern Predictor, Trivia
  Blitz, Lights Out and Word Guess. `lib/arcade/games.ts` lists every game.

Every staked game moves Gold, StackChips' only currency. Gold can be bought but
never cashed out, and no game is decided by house odds: it is skill,
performance against a challenge, or another player.

## Progression and identity

Players collect a roster of illustrated seat-art characters (bought, earned,
or unlocked by rank) that double as their avatar everywhere — profile photo,
store, and how they're drawn at a seated opponent's own seat. Missions and
achievements credit Gold automatically as you play; most PvP games (and
poker separately) keep a leaderboard and a per-friend head-to-head record.
Gold can be topped up for free (a daily grant with a streak multiplier, and a
small top-up every 12 hours when a balance runs low) or purchased with real money;
voluntary one-time/monthly support payments are also available and grant no
gameplay advantage.

## Run it

```bash
pnpm install
pnpm dev
```

Open `http://localhost:3000`. With no environment values the server uses an
in-memory store, which is useful for local evaluation and still keeps all
game logic off the client.

To test from an iPhone or another device on the same Wi-Fi network, run
`pnpm dev:network`, then open `http://YOUR-COMPUTER-LAN-IP:3000` on the
phone. Allow port 3000 through the computer firewall. PWA installation is not
required for browser play; service workers are intentionally disabled during
development.

To try StackAcres with a stocked farm, run `pnpm practice` and open the address
it prints. It never touches a database, even with a filled `.env.local`, and
the farm goes away when the server stops. `pnpm practice --phone` also lets a
phone on the same Wi-Fi in. The clock panel moves a farm through its seasons:
one hour is four farm days.

For persistent Supabase mode:

1. Create a Supabase project.
2. Apply `supabase/migrations` with the Supabase CLI: `supabase link`, then
   `supabase db push`. Merging code never applies a migration by itself.
3. Copy `.env.example` to `.env.local` and provide the project URL,
   publishable/anon key, and service-role key. Other values there (Stripe,
   Web Push, Turnstile, admin/cron secrets) are optional — each feature they gate
   stays off until its keys are present. Set `SESSION_SECRET` anywhere real
   people can reach: without it, session cookies are unsigned.
4. Restart the Next.js server.

Never expose `SUPABASE_SERVICE_ROLE_KEY` (or any other server-only secret in
`.env.example`) as a `NEXT_PUBLIC_` value.

## Security and game model

- The browser sends only intents (fold/check/call/raise, a board move, a
  puzzle guess, a challenge/accept) — never a game outcome.
- Each game's rules engine (`lib/game/`, `lib/pvp/`, `lib/cribbage/`,
  `lib/arcade/`) owns randomness, validation, state transitions, and
  payouts. For poker specifically that's the shuffle, deck, hole cards,
  betting validation, street transitions, bot decisions, seven-card
  evaluation, side pots, and payouts.
- API snapshots strip anything the requesting player shouldn't see (deck,
  opponents' hole cards pre-showdown, etc.).
- Private game state is protected by RLS with no client read policy.
- Supabase Realtime publishes only a safe version signal; clients refetch a
  player-filtered snapshot from the API.
- State, balances, an audit action, and the realtime signal commit together
  in one optimistic, atomic database transaction.
- Every staked action follows the same money-ordering rules: debit before
  the thing it pays for exists (a failed creation refunds), credit only
  after a version-guarded settlement write is confirmed, settlement is
  always a single credit, and escrow releases exactly once.
- Every action is retained in an append-only audit ledger.

## Verification

```bash
pnpm test
pnpm lint
pnpm build
```

`pnpm test:e2e` (Playwright) covers flows and UI that unit tests can't —
use it when changing a game's rules or layout. The engine test suite covers
hand ranking, wheel straights, card redaction, repeated complete hands, and
chip conservation, plus each other game's own rules and money-ordering
invariants.
