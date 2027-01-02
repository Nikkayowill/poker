# StackAcres code review, 2 January 2027

A read of every StackAcres TypeScript file for logic flaws, dead fallbacks, slow structure and TypeScript
practice. This page says how it was done, what was changed, what was found and left, and what the findings
teach about structuring the game. Branch `claude/festive-shannon-3c5hwk`.

## How it was done

1. **The compiler, stricter than the project runs it.** Each strict option was switched on alone and its errors
   counted for StackAcres source, tests left out.
2. **Type-aware lint** (`typescript-eslint` with the project's types): conditions the types say can never fire,
   casts that change nothing, switches with no exhaustiveness check, promises nobody awaits.
3. **Eight readers, one per area**, each reading its files whole: crop and economy rules; animals, hunting,
   fishing and the businesses; the action pipeline and guides; the service; the stores; map logic; the Phaser
   scene; the farm screen. They changed nothing. Each finding was checked against the code before it was applied.

| Check, StackAcres source only | Count |
|---|--:|
| Standard `tsc --noEmit` | 0 errors |
| `noUncheckedIndexedAccess` | 1,315 |
| `noPropertyAccessFromIndexSignature` | 220 |
| `exactOptionalPropertyTypes` | 117 |
| `noUnusedLocals`, `noImplicitReturns`, `noImplicitOverride` together | 5 |
| Lint: conditions the types call unnecessary | 279 |
| Lint: non-null `!` | 125 |
| Lint: casts that change nothing | 81 |

Nothing here was measured in a browser. Every "less work" item is traced through the code, not profiled; the
[performance audit](stackacres-performance-audit.md) has the measured numbers and the tools to take new ones.

## What changed

**Flaws fixed**

- Two Farm Board claims, two acres or two quest places pressed quickly shared one in-flight intent, so the second
  press was dropped (`intentOf`, `farm-actions.ts`).
- A farm answer that failed while being shown was reported as "Could not reach the farm", and the next press
  asked for the same thing again (`use-farm-actions.ts`).
- A refused Gold refund was neither retried nor logged: a refusal comes back as an answer, not a throw
  (`refundGoldLedgered`).
- The screen guessed a town order filled without checking the goods were held, and left them on the shelf.
- A shop with one delivery hour got its truck on the first farm day only; the day was counted in real
  milliseconds (`work-store.ts`).
- A townsperson with no offset on a frame of no time divided zero by zero and stood at NaN (`npc-mind.ts`).
- A walk in progress carried on inside a room entered by a tap on its door (`travelTo`).
- Earl's bed test read a square on the next row for a point just off the map's edge (`hand-route.ts`).
- An owner could cover the kitchen only while a sentence of display text kept its wording
  (`restaurant-manager.ts`).
- Fishing bites were keyed by a constant in the repository when `SESSION_SECRET` was empty.
- A claim passed no save generation where the other three stores pass null, and dropped the database's error.
- The sow timer and a hunt's walk-away used the action sender from an older render.

**Less work**

- The feet test (`footClear`) builds nothing. It made five arrays and four strings per step of every walker.
- The map redraws crops and animals only when something drawn changed, not on each tick of the farm's clock.
- The action-key sweep is one indexed delete, not a read plus up to 200 deletes ahead of a player's action.
- Sprinkler cover looks beds up by slot once per farm view; obstacles are looked up by square.
- Whether a day holds water is worked out once per day, not five times per crop per view.
- The Market settles once per view. Recipes are grouped by machine once. Item ids are tested against a set.
- The water check no longer scans every prop for the dock each frame. Warming the next place runs four times a
  second. Animals standing still stop re-setting the same frame.
- The dissolve's picture of the whole screen is dropped when the dissolve ends.

**Dead code removed**

- 45 `data ?? []` after a thrown error, a try/catch that could not fire, a guard whose two branches were the
  same, a second declaration of `ShotResult`, two building checks that return at once for the animals they were
  given, a list rebuilt every townspeople update and never read, and a per-frame loop for windmill blades no map
  has.

## Fixed in a second pass

- **The Lounge's daily snack cap.** The count was read, then spent against, so two orders at once both passed. A
  place at the bar is now claimed in one step in the secret ledger and given back if the snack is not served. A
  test sends two orders at the last place and fails without the claim. It adds one small ledger row for each day
  a player buys a snack.
- **The farm's one-second clock.** A unit whose reading says the same as the last one is handed back as the same
  object (`withLocalClock`). A farm of crops now leaves its unit memos and the map alone between days. An animal's
  progress still moves every second, so a farm with animals working still recomputes.
- **Sowing a crop** no longer counts occupied units for a cap only animals have.
- **The memory store** lays a collect's changed columns over the stored row, as the database does.
- **Effects started in one place** (a struck tree, a pour, a hoed row, a felled tree) no longer finish in the next.
- **The line twitch and the hunt's print fade** run by time, not by frame count. The two constants were converted
  from their 60 frames a second values and want a look on a 120 Hz screen.

## Found and left

Each needs a decision or a play-through.

| Finding | Why it was left |
|---|---|
| `act` is rebuilt on every farm change, because its prediction context lists thirty values (`stackacres-farm.tsx`) | Reading the farm through a ref makes it stable. It changes when every guess reads the farm, so it needs the game played by hand |
| The restaurant's half-second clock is state in a hook the farm screen calls, so the whole screen re-renders twice a second inside the kitchen | Moves the clock into a child component; several values the hook's handlers use are derived from it |
| Every action reads the `profiles` row at least twice, five times for a replant | Touches every service signature and the tests that call them |
| One sow tap still makes about seven round trips in a row before the write | Making them parallel must keep the order refusals are given in |
| Past 50,000 Gold a day, potatoes sold one at a time pay 1 each, and ten at once pay 6 (`crop-pay.ts:20`) | Lowers what a player earns and needs a migration with it. Kayo's call |
| Forestry's "one swing less" applies to yard trees and not to land-clearing trees | Rule or wording; Kayo's call |
| The fishing and hunt mini games leave four screen-sized canvases each in the texture store | They are replaced by the next game, so it does not grow. Removing them during shutdown may warn |
| Ember sparks live 1.2 to 1.6 times their set life through operator precedence (`ambient.ts:148`) | Fixing it changes the look |
| Town routes built while the player is on the farm use the car lanes | May be deliberate |
| "Did it land?" is answered by comparing a count in six purchases | Needs a key per write |
| A bad `_supply` value in one Market row fails the whole farm read | Dropping it could lose a paid delivery; needs a decision |

## What the findings teach

**1. Make the type say what is true, then delete the guard.** Most of the 279 "unnecessary" conditions are not
safe to delete. `STACKACRES_FEED` is a `Record<string, Def>`, which tells the compiler every key exists, so
`if (!item)` on a player's id looks dead and is the only thing stopping a bad id. The fix is the type: a union of
known ids, or `Partial<Record<…>>`. Then the compiler demands the guard where it is needed and rejects it where
it is not. `noUncheckedIndexedAccess` is the project-wide version of this, and 1,315 errors is the size of that
job.

**2. One discriminated union beats optional fields.** A crop has `growDays` and no `hungerMs`; an animal the
reverse. One type with both nullable forces `!` and runtime throws at every use. Two types joined by a `kind`
or by the key let the compiler narrow.

**3. A `!` or an `as` marks a place the compiler was told to stop looking.** Each of the 125 and 81 is either
provably fine (say why in the type) or a bug that has not happened yet. A type guard (`isInstitutionId`) narrows
and needs neither.

**4. A fallback should name what it protects against.** `?? 0` on a database column that can be null is
correct. `?? []` after `if (error) throw` protects against nothing, and hides the day it starts to matter.

**5. A game rule is a pure function.** Everything in `lib/stackacres/` takes values and returns values: no
clock read, no random call, no database. That is why the server and the screen can run the same rule, why the
tests are fast, and why this review could check a guess against its server twin line by line. Randomness comes
in as a seed; time comes in as a number.

**6. The server decides; the screen guesses.** A guess must refuse exactly where the server does, or the screen
shows something that never happened. The town-order guess skipped the server's goods check.

**7. Identity is how one part tells the next that nothing changed.** React memos and the Phaser scene both ask
"is this the same object?". Hand over a new array every second and everything downstream redoes its work. Keep
the old object when the content is the same.

**8. Per-frame code allocates nothing and scans nothing.** Sixty times a second, a small array is garbage and a
`find` over 1,200 props is a frame's budget. Work out at area load what only changes at area load; compare
squared distances; keep a list, not a search.

**9. A lookup inside a loop is a map built before the loop.** `find` inside `for` is the shape behind most of
the slow findings here.

**10. Never match on display text, and never write a number twice.** The kitchen rule keyed on a sentence; the
stocker cap was `3` in one file and `MAX_STOCKERS` in another.

**11. An identity must be as specific as the thing it protects.** The intent key that stops a double press has
to tell two different asks apart.

**12. Catch narrowly.** One `catch` around a request and two hundred lines of handling turned a bug in the
handling into "check your connection".
