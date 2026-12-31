# Names, lives and bloodlines

Kayo asked on 27 December 2026: "make sure u can name ur animals", "and that they have life spans, match it with breeding seasons". This is one system that does all three.

Rented animals (the ones that go back with their batch) are not in the breeding system: they cannot pair and show no age, traits or family.

## Kayo's choices

Kayo settled two of these on 27 December 2026: an old animal rests, and pairing costs 40% of buying. The life spans and seasons stand as proposed unless Kayo changes them. The numbers sit together at the top of `lib/stackacres/bloodlines.ts`, so changing one is a one-line edit.

### 1. What pairing costs: decided, 40%

Pairing costs 40% of buying one outright. Pairing is slower than buying, needs two animals and needs a free place in the pen.

| | Buying one today | Pairing |
|---|---|---|
| Hen | 1,250 | 500 |
| Sheep | 8,500 | 3,400 |
| Cow | 33,500 | 13,400 |

Cheaper makes raising the usual way to grow a herd. Dearer keeps it for players after a fine line. All of it is Gold leaving the game.

### 2. How long they live, and when they breed

A farm year is 56 farm days, 14 to a season.

| | Breeds in | Young comes after | Grown after | Gives, then rests |
|---|---|---|---|---|
| Hen | Spring | 5 farm days | 14 farm days | 140 batches |
| Sheep | Autumn | 14 farm days | 14 farm days | 120 batches |
| Cow | Summer | 21 farm days | 28 farm days | 96 batches |

**Growing up and carrying young count days the player does something on the farm.** Someone away for a month comes back
to a lamb one day older.

**A grown one ages by the batches it gives, and by nothing else.** Kayo approved this on 30 December 2026. Life was
first counted in farm days, so a cow retired before paying for herself on a farm that was played for hours at a time.
The last quarter of its batches is old age: one less in each, and no more young.
[Why these numbers](stackacres-balance-recommendations.md).

### 3. What happens at the end: decided, it rests

| | What the player sees | What it does to the farm |
|---|---|---|
| **Earned its rest** (Kayo's choice, built) | It stops giving and stops eating. It stays until the player says goodbye. Then it goes to Ray's high meadow and the herd book remembers it | A bought animal stops paying one day, so a herd needs young ones. The most Gold leaves this way |
| **Keeps giving** (not chosen) | An old one goes on for good, giving one less in every batch | The gentlest. Breeding becomes about better animals, not needed ones |

No animal ever dies on its own in either. The word "dies" is not in the game.

### 4. The animals players already own

They start as young adults, with every batch still ahead. The change to counting batches did the same for all of them.

## Trying it

`pnpm practice` opens a farm on your own computer on the first day of spring, with two hens, two sheep and two cows. No database is used, so the migration isn't needed. Hens can pair straight away. Move the clock 14 farm days for summer and cows, and 14 more for autumn and sheep.

## How it plays

**Names.** Tap a name in the Animals sheet to open that animal's page, then **Rename**. Any animal can be named, hogs and steers too. A blank goes back to the name it came with.

**A life.** Growing up, in its prime, getting on, earned its rest. A young one is drawn small and grows. An old one gives one less in every batch.

**Having young.** In a kind's season, open one's page and pick a partner. Both must be grown, not too old, tended today and not close family. Each can have young once a farm year. When the day comes, the card says so and the player goes to meet it. A full pen keeps the parent waiting and loses nothing.

**What runs in the blood.** Each trait goes from 0 to 5 and follows one parent or the other, with a chance to come out a point better.

| Trait | What it does |
|---|---|
| Giving | One more in every batch at 2 points, two more at 4 |
| Hardy | 5% more batches for each point |
| Gentle | Better odds for its young |

A bought animal has 0 or 1 in each, so none gives more than it does today. The best line takes many generations of choosing.

**Coats.** Plain, russet, slate and honey. Each animal carries two and shows the stronger one, so two plain sheep can have a honey lamb. A player learns what an animal carries by its young.

## Gold

| | |
|---|---|
| Out | The pairing price, once |
| In | At most two more produce in a batch, from an animal bred over generations. It is sold like any other, under the same daily ceiling |
| Less in | An old animal gives one less, and a resting one nothing |

The pen limits still cap how many animals can be earning at once.

## Who decides

The server decides everything here. It rolls what a young one is made of once, as it writes it, so nothing can be rolled again.

- `lib/stackacres/bloodlines.ts`: every rule, pure and tested. The browser uses the same functions to show what is coming.
- `lib/server/stackacres-herd-book-service.ts`: keeps the book up to date and lays it over the farm's animals, so feeding, collecting and drawing agree.
- `supabase/migrations/20261227173828_stackacres_herd_book.sql`: two new tables, five functions. A birth writes the animal and its page together or not at all.
- `supabase/migrations/20261230212413_stackacres_age_by_batches.sql`: one column and one function, to count batches. **Not applied yet.** Until it is, no grown animal ages, and the ones already here show as new.

**The migration is not applied.** It adds and changes nothing else, so old saves open as they did. Until it is applied, the game plays as it did before: no names, no ageing, no pairing.

## Names and safety

A name is up to 16 characters. The server cleans it the way it cleans player names: hidden and direction-changing characters go, and it needs a letter or number. Only the farm's owner ever sees it, because no screen shows one player's animals to another. If that ever changes, names need a word filter first.

## What it leaves open

- The fair, where a fine line wins ribbons, is the next stage in the [roadmap](stackacres-living-world-roadmap.md).
- Dogs and cats have no names or ages yet.

## The visiting sire and the fair

`lib/stackacres/stud-and-fair.ts`. A sire is a different one each farm year. He is never a row in the herd book:
only his id is kept, as a young one's other parent, so he takes no pen place and his daughters can't be paired
with him. The fair takes one of each kind a farm season and pays a ribbon. Prices and points are in
[the expansion notes](stackacres-agricultural-expansion.md).
