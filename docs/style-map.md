# Where things live — a style map for manual tweaks

This is for hand-editing layout (card sizes, seat positions, table shape,
colors) without going through AI. It's a map, not a tutorial — open the file,
find the rule, change the number, reload.

## The big picture

```
components  →  app/api  →  lib/game  →  lib/server  →  memory | Supabase
```

For **visual** stuff specifically, ignore most of that — you mostly need two
folders:

- `app/styles/` — all CSS, split into numbered files, imported in order
  by `app/globals.css`. The number is load order, not importance: a rule in
  `12-responsive.css` can override one in `06-table.css` because it loads
  later, and moving a file earlier/later in `globals.css` can silently break
  things. **Don't renumber files** — add new ones at the next free number.
- `lib/scene/table-anchors.ts` — where the seats, board, pot and bets sit on
  the poker table. The table is drawn through a perspective camera, so these are
  **JavaScript constants in metres**, not CSS. Changing a CSS `left` or `top`
  for one of them does nothing once the table has loaded. The table in
  `app/styles/CLAUDE.md` lists the real source for each one.

## Cards

- **Shape/size**: `app/styles/07-cards.css`
  - `.card-large` — your own cards when dealt. The board and your seated hand
    set their own size (see below, and `16-first-person.css`).
  - `.card-small` — opponents' cards and the small cards in Cribbage.
  - `.card-index` — the rank/suit glyph inside a card,
    sized in `cqw` (container query width) so they scale with the card
    itself — you basically never need to touch these directly.
  - The suit shapes (♠♥♦♣) are inline SVG paths in
    `components/table/playing-card.tsx`, not CSS.
- **Where cards sit**:
  - Hole cards: inside `.player-seat` / `.seat-cards`, so they move with the
    seat (see below) — you don't position a card, you position its seat.
  - Community cards (the board): `communityCardsAnchor()` in
    `lib/scene/table-anchors.ts`. Raise or lower `BOARD_DEPTH_FRACTION` to move
    the row away from or towards the viewer. Its size limits are
    `RACETRACK_BOARD_CARD_MIN_PX` and `_MAX_PX` in
    `components/table/poker-table.tsx`.

## Seats (where players sit)

- **Position**: `lib/scene/table-anchors.ts`. `SEAT_SPACING_DEG` spreads the
  seats around the table, and `SEAT_OFFSET_PER_SEAT` nudges one seat.
  (`lib/game/table-geometry.ts` only places seats for the first frame, before
  the camera is ready.)
- **Seat appearance** (the figure, nameplate, cards, pills):
  `app/styles/08-seat.css`. Key selectors:
  - `.player-seat` — the positioned box itself (`position: absolute`).
  - `.seat-figure` — the avatar art.
  - `.seat-plate` — the name/stack pill under the figure.
  - `.seat-cards` — z-index only; actual card size comes from 07-cards.css.
  - `.seat-current`, `.seat-away`, `.seat-muted`, `.seat-winner` — state
    variants (whose turn, sitting out, folded, won the hand).

## Table felt, rail, pot, HUD

In `app/styles/06-table.css`, except where noted:
- `.poker-table-wrap` — the outer table box.
- The felt and rail are painted in `components/table/scene/paint-room.ts`.
- `.center-pot-amount` — the "Pot $X" label. Its position is
  `POT_DEPTH_FRACTION` in `lib/scene/table-anchors.ts`.
- `.table-hud`, `.table-feed` — the on-table info
  overlays (action feed, blind timer).

## Action bar (fold/call/raise buttons)

`app/styles/09-action-bar.css` and `components/table/action-bar.tsx`.

## Responsive breakpoints

`app/styles/12-responsive.css` is where phone/tablet/desktop overrides live
— it loads **last** among the layout files on purpose, so it can win against
`06-table.css`/`07-cards.css`/`08-seat.css`. If a change works on desktop but
not on your phone (or vice versa), the override fighting you is probably in
here. Search for the selector you just edited — there's likely a
`@media (max-width: ...)` block for it further down this same file.

## Colors / spacing tokens

`app/styles/01-tokens.css` — CSS custom properties (`--ink`, `--gold`,
`--felt`, `--brand-purple`, etc). Two palettes live side by side on purpose:
- `--felt`, `--gold`, `--surface` etc → the **game itself** (table, chips,
  cards). Stays green felt + gold, deliberately untouched by the chrome
  reskin.
- `--brand-*` → the **chrome** (lobby, menus, sign-in, everything that isn't
  the table). Don't reach for a `--brand-*` token inside 05–09, 16, 17, or 99
  — those files are the game.

## The table renderer

There is one table renderer, the 2.5D racetrack: a room painted on `<canvas>`
by `components/table/scene/racetrack-scene.tsx`, behind DOM seats, cards and
HUD. Its shape, seats and camera are in `lib/scene/table-anchors.ts`, and the
CSS that applies only to it is `app/styles/42-racetrack-table.css`. Anything
there wins over files 06 to 17.

## Quick cheatsheet

| I want to... | Edit |
|---|---|
| Make the board cards bigger/smaller | `components/table/poker-table.tsx` → `RACETRACK_BOARD_CARD_MIN_PX` / `_MAX_PX` |
| Move the board or the pot | `lib/scene/table-anchors.ts` → `BOARD_DEPTH_FRACTION` / `POT_DEPTH_FRACTION` |
| Move the seats | `lib/scene/table-anchors.ts` → `SEAT_SPACING_DEG` / `SEAT_OFFSET_PER_SEAT` |
| Move a player's bet | `lib/scene/table-anchors.ts` → `CHIP_INSET_PER_SEAT` / `CHIP_OFFSET_PER_SEAT` |
| Change the felt or rail color | `components/table/scene/paint-room.ts` |
| Change a color everywhere at once | `app/styles/01-tokens.css` |
| Fix something that's only wrong on phone | `app/styles/12-responsive.css` (search for the selector) |
| Change the action bar buttons | `app/styles/09-action-bar.css` |
| Change the camera angle | `lib/scene/table-anchors.ts` → `CAMERA_ELEVATION_DEG` / `CAMERA_FOV_DEG` |

## Two easy ways to break the whole stylesheet

- **An unbalanced `/* */` comment.** One unclosed comment block in *any*
  numbered CSS file kills the entire cascade silently (PostCSS drops it,
  and neither `tsc` nor eslint reads CSS). If styling suddenly looks totally
  broken after an edit, check you closed every `/*` you opened.
- **Reordering `app/globals.css`'s `@import` list.** The numbers are load
  order. `12-responsive.css` and `99-scene.css` in particular are pinned
  near/at the end on purpose — moving them earlier makes their overrides
  stop winning.

Run `npm test` after a change if you touched anything structural —
`stylesheets.test.ts` specifically guards against the unbalanced-comment
trap above.
