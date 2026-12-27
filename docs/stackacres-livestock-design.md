# Living herds

Kayo asked for a massive upgrade to livestock on 27 December 2026. This is what changed, who is in charge of what, and what it costs.

## What the player notices

**Animals live.** Each one grazes, ambles, lies down to chew, sleeps at night and rests more in the rain. Every animal has a temper of its own (bold, shy, greedy, lazy or curious), and the Animals sheet says which. A hungry one comes to the near side of its pen and asks. One you have looked after for three days running trots over to say hello.

**You work the animal, not its square.** Walk up to any animal and the action key feeds it, takes what it gives, or tends it. It comes to meet you, so a fence between you is not a problem. Tending used to be a button in a sheet only.

**Rounding up.** "Round up" in the Animals sheet starts it. There are no new controls:

1. Walk at them and they move away from you. Come in slowly and they walk. Rush and they scatter.
2. Pressed, they bunch with their own kind. Back off and they settle.
3. **Bell** calls them to you. The better you have looked after one, the sooner it comes.
4. A guard dog works the far side and fetches strays.
5. **Settle** sets each one on the nearest free square, inside a pen or out, and counts as today's visit for everyone.

**Stop** sends them all home. Nothing can be lost.

**Fixed on the way.** Sheep were drawn as pink pigs. Wool, eggs and milk now hop to the farmer: before, the animal itself flew into his hands. Several breeds floated off their shadows when they stood side on.

## Who decides

Where an animal wanders is only a picture. The server knows one square per animal and nothing else.

- `lib/stackacres/herd-mind.ts` moves the animals. It is pure and tested on its own.
- `lib/stackacres/herd-settle.ts` picks a square for each when they settle.
- `settle-herd` sends those squares. `settleStackAcresHerd` checks each one again for beds, fences, buildings, overgrown land, dogs, other animals and who owns the animal. One that will not do is skipped and that animal keeps its old square.
- Tending keeps its rule: once per animal per UTC day, guarded in the write.

Saves need nothing. There is no migration.

## Gold

None moves. Settling is a free move plus the free daily visit, the same as tapping every animal. The care bonus keeps its cap of two extra per batch. The test that lists every action that touches Gold names `settle-herd` as one that does not.

## Phones

The herd step is plain arithmetic. Forty animals and a dog must average under 2 ms a frame in the tests. That is on a computer, so a real phone still needs a look. Bubbles last two seconds and each animal shows one at most every nine.

With reduced motion on, animals stand still as before. A round-up still moves them, because the player is the one doing it.

## Not built: Kayo's choice

Breeding and bloodlines is the natural next step: two trusting animals of a kind, a young one that takes after both, and traits worth breeding for. It needs a new table and a price, and the price decides whether it is a Gold sink or a Gold source. Nothing here depends on it.
