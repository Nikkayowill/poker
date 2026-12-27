# The living world: livestock and hunting

Kayo's aim, 27 December 2026: "im trying to be the most in depth phaser game on the net". This is the order of work for livestock and hunting. **Kayo owns the order.** Move a stage up or down and the next work follows it.

Every stage is its own pull request and is worth playing without the next. The test for each is in [the direction](stackacres-direction.md): depth, not busywork. A system belongs here if it makes one particular animal, or one particular hunt, matter for many days, and if it feeds something else the player already does.

## Stages

| # | Stage | What a player gets | Needs a database change | State |
|---|---|---|---|---|
| 1 | Living herds | Animals with tempers, and rounding them up on foot. [Design](stackacres-livestock-design.md) | No | #964, waiting to be played |
| 2 | The hunt | Trail, stalk, shot and score. [Design](stackacres-hunting-design.md) | No | #965, waiting to be played |
| 3 | Names, ages and bloodlines | Name an animal. It is born, grows, has its best years and grows old. Breeding seasons fit its life, and young take after both parents. [Design](stackacres-bloodlines-design.md) | Yes | Built, waiting for Kayo's numbers and to be played |
| 4 | The farm fair | Judged on looks, temper and care, once a farm season. A good line wins ribbons and better prices for its milk, wool and eggs in the City | Yes | Not started |
| 5 | Hunting journal | Each animal in the woods is one of a few you come to know: the old stag, the one-eared boar. Sightings, tracks, where they feed and when | Yes | Not started |
| 6 | Woods that answer back | Hunt one wood too often and it goes quiet. Leave it and it fills up. A salt lick or a patch of clover draws them | Yes | Not started |
| 7 | Dogs that work | The farm dog learns: gathers sheep better with practice, and points on a hunt | Yes | Not started |
| 8 | From field to table | Named, well-kept animals and clean shots give better meat, cheese and wool, which make better dishes and City orders | No | Not started |

## How they feed each other

- Care and trust (1) decide which animals are ready to breed (3). Good lines win at the fair (4). Winners sell for more in the City and cook better (8).
- The stalk score (2) becomes how much you learn about an animal (5). Knowing it tells you where it will be and when to leave it alone (6).
- A dog bred and trained on the farm (3, 7) helps in both the pasture and the woods.

## Rules every stage keeps

1. A player who only wants to farm never has to touch any of it.
2. Nobody loses anything for being away. Time only counts against an animal while its player is there.
3. The server decides anything worth Gold, and works it out from the player's moves.
4. New rows and columns only. Old saves open as they did.
5. No numbers settled by code alone. Prices, lifetimes and odds are Kayo's, and they sit in one file with a table beside it.
