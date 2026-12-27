# StackAcres playtest, 27 December 2026

Run by Claude against `origin/main` at `d63e79bc` (through #954), with the four fix branches below merged together on top for the last pass.

**How it was run:** requests to the game's own API on a local server with the in-memory store. The farm clock was moved with the Chrono-DeLorean dev route. No browser, no phone, no production data. Anything about how the game looks, sounds or moves was not checked here.

## Fresh farm to first loaf

| Step | Result |
|---|---|
| Start | 2,000 Gold. The pouch gives 3 Radish Seed and 3 carrots. A second claim gives nothing |
| First crop | Radishes ready the next morning. 6 picked |
| First sales | 12 and 15 Gold |
| Wheat | 3 seeds for 9 Gold, ripe on farm day 6 |
| Wood | 15 Wood took 4 swings |
| Equipment | Feed Grinder 200 Gold and 15 Wood, Oven 500 Gold. **700 Gold in total**, 1,318 Gold left |
| Bread | Flour, then 2 Bread. The bread goal was recorded, and reopening the farm kept it |

**First step likely to need help:** finding the Feed Grinder. After the seven first-day jobs, the only pointer to it is the Wheat guide. This is read from the code, not seen with a real player.

## Coop and hen

Played from a fresh farm with no Gold added.

- 24 hand-watered carrot beds brought the farm to 4,356 Gold on farm day 12.
- The coop took 2,500 Gold, 25 Wood and 12 Straw.
- **Before the fix**, three of the four fence sections from the Buildings tray were refused. Four Fence tool sections (8 Wood) worked.
- The hen cost 1,750 Gold bought outright, which left about 150.
- Reopened 24 hours later: the hen was hungry with its progress full. Gold and Straw had not moved. Feeding it made the eggs ready, and 4 were collected.

## Launch checklist, local pass

| Check | Result |
|---|---|
| Mill takes 15 Wood once and is there after a reload | Pass |
| Mine boulder pays 2 Stone a swing for 4 swings, then nothing | Pass |
| Crops and machines finish while away | Pass |
| Contract sent from two tabs pays once | Pass |
| Double taps and repeated requests land once | Pass |
| Selling or building without the goods is refused, Gold unchanged | Pass |
| Animals produce while away | Works differently from the checklist. Progress continues, but a hungry animal holds its eggs or milk until it is fed |
| Storage limits | Only the restaurant fridge has a cap (300). It refuses the extra item with a message |

Restaurant service also passed: order, walk away, prep, cook, plate, pick up, serve and till. Serving or paying twice counts once. Picking a berry bush twice pays once.

## Defects found and fixed

| Branch | Problem | Fix |
|---|---|---|
| `fix/stackacres-hen-feed` | Hens ate the farm's Wheat with a full Feed Sack, while the screen showed the sack going down | The server uses the sack first |
| `fix/stackacres-hen-feed` | Feeding a pen blamed feed when Straw was missing | It names Straw |
| `fix/stackacres-hen-feed` | Buying a crop outright could take Gold and give nothing if the bed failed to load | The bed is read before Gold is taken |
| `fix/stackacres-coop-fences` | Fence sections behind a coop, or against another section, were refused | A fence section no longer needs a clear square in front |
| `fix/stackacres-coop-fences` | A Far Field coop counted Homestead fences, and only the first coop was checked | Each coop is checked on its own map |
| `fix/stackacres-homestead-building-ground` | Beds, fences, animals and sprinklers could go inside Homestead buildings, and buildings on top of them | Each is refused with a reason |
| `fix/stackacres-homestead-building-ground` | A Homestead building blocked the square with the same number in the Far Field | Each map is checked on its own |

Checks on all four branches together: 7,308 unit tests pass and 71 are skipped, types are clean, lint has no errors, and the production build passes. The browser, integrity and SQL suites were not run.

## Pixel art

`art/stackacres-launch-polish` recolours existing art without changing any outline: an orange rope and stitches on the carrot seed pouch, pale trim and eave shadows on four small sheds, and warm light on Ray's portrait. The amber leaf from `ui/title.png` was not done: that picture has no amber leaf in it, and the game does not use the file.

## For Kayo to decide

- **The amber leaf.** Where should it appear?
- **Eggs and milk held while hungry.** Existing tests expect this. If the checklist wording is what you want, the rule has to change.
- **Fence prices.** A section from the Buildings tray costs 250 Gold and 4 Wood. The Fence tool costs 2 Wood and also counts for a Homestead coop.
- **Feed Silo.** It still uses shelf Wheat before the sack, as its own notes say. Hand feeding now does the opposite.

## Still needs a person

- Real iPhone and Android, portrait and landscape, and Add to Home Screen.
- Walking through bushes, and playing a restaurant shift by hand.
- The live-site checks on a real account.
- The live rate limit.
