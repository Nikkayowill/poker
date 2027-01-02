# The hunt

Kayo asked for this on 27 December 2026, after playing the first scoped-down rebuild (#965): the pulsing and the
messages over and over were awful, and hunting should be realistic and organic, with a scope you aim and shoot and a
little of StackDead in the shooting. This replaces that build.

## Research

| Seen in | What it does | What StackAcres takes |
|---|---|---|
| [theHunter: Call of the Wild](https://pcgamer.com/the-hunter-call-of-the-wild-review), [also](https://gamingtrend.com/feature/reviews/its-hunting-seasoned-thehunter-call-of-the-wild-review) | Long quiet stalks. Wind, range and where the bullet lands matter more than reflexes | Patience is the skill. Wind, range and the vitals are the whole shot |
| [Red Dead Redemption 2](https://redbull.com/us-en/red-dead-redemption-2-hunting), [also](https://www.gamesradar.com/uk/red-dead-redemption-2-hunting-tips/) | Watch first, pick the animal, then one careful shot | The clearing is seen with your own eyes before the scope comes up |
| [Sniper scope sway](https://www.tvtropes.org/pmwiki/pmwiki.php/Main/SniperScopeSway), [wobble aiming](https://giantbomb.com/wiki/Concepts/Wobble_aiming) | The sight drifts, and holding a breath steadies it for a moment | Hold breath, with a limit that punishes holding too long |
| [Mobile shooters](https://www.gamedeveloper.com/business/ux-deep-dive-painful-reality-of-building-fps-experiences-on-mobile-part-2), [Hunting Clash](https://m-s-y.com/en/app/review/hunting-clash/) | Landscape, one thumb aims, big separate buttons to scope and fire | Drag to aim, Fire and Hold Breath under each thumb |

Two rules came out of it, both Kayo's:

- **The woods say things, the screen does not.** An animal's head, the leaves on the wind and the sound of a snort carry
  what a line of text used to.
- **Nothing is scripted.** The game never says "now". The player decides when they are set up, and whether to shoot at
  all. A clean shot is rewarded. A bad kill costs.

## What makes the next encounter different

[Dungeon Crawler Now](https://github.com/JohnVonDrashek/dungeon-crawler-now/tree/c64ee3c6247eafd9f0efa09403b111a6925232c7/src)
varies room layouts, opponents and attack timing. A ranged enemy backs away when crowded. The spawn system warns
players before danger arrives. Bosses change patterns as the fight goes on.

StackAcres already varied the route and which senses matter on the approach. The clearing was where that variety
fell away. Every species followed the same routine, the wind held steady and the second shot was always a slow drift.
The hunt now gives the player three things to read.

- A lookout that notices movement turns and snorts. Freeze and the group can settle. A second snort needs a fresh scare.
- A head comes up before a step. Rabbits and squirrels dart, birds peck and take short steps, foxes and coyotes cover
  more ground, deer and elk browse, and raccoons, boar and bears linger over food. Sometimes the head goes back down.
- Wind rises and eases in the same direction. Wait for a lull or compensate for the gust. After a miss, a fox stands
  listening for 1.3 seconds and a boar for 2.9 before moving again. Both give eight seconds in all after the bound.

The farm keeps its existing skill levels, unlocks and harvests. The reward for reading a cue is a better chance at a
clean shot. The comparison informed the design. No code or assets were imported.

## Deep Woods · January map pass

The old Deep Woods clearings acted like hunt buttons. They asked the server for a trail, then drew it from the
farmer's current position to a random point elsewhere. Knowing the map gave the player little advantage.

| Reference | What informed the map |
|---|---|
| [Way of the Hunter 2 developer FAQ](https://ninerocksgames.com/posts/way-of-the-hunter-2-faq) | Tracks connect places animals use. A spooked animal may leave fresh sign worth following. |
| [theHunter: Call of the Wild developer guide](https://blog.playstation.com/2021/08/30/thehunter-call-of-the-wild-7-tips-to-master-desert-hunting-in-rancho-del-arroyo/) | Feeding, watering and resting ground give the map a rhythm that the player can learn. |
| [Bow Hunter on Steam](https://store.steampowered.com/app/3718170/Bow_Hunter/) | The top-down approach carries into the first-person shot. Check that the chosen animal reads as the same one across the transition. |

Kayo also supplied [a Way of the Hunter 2 tutorial](https://youtu.be/AhfVQLUeh5M). Its captions were inaccessible during this pass.

The Homestead gate leads to a main trail. Bramble Warren is the nearest place to look for small game. Birch
Meadow opens up on the north-west side, and Alder Wallow sits near the creek and pool to the east. The high trail
joins the meadow and wallow from behind. The creekside path makes a longer loop back to the Homestead trail.
All three habitats are named on the map. The fork and the two loops give the player ways to approach from
more than one direction or walk out without doubling back through a herd.

Each place has an approach with fresh prints, a feeding pocket, and a nearby refuge. The farm clock changes
which animals use each habitat. They are present with or without hunting gear. Follow prints, watch for movement,
or keep walking. Spooked animals leave new prints toward cover, and the ordinary Homestead gate is the way out.
The Far Field guide holds equipment options, the journal and free practice.

The first time a player raises an owned weapon on a visible animal, the server matches it to its habitat and time
window, checks tags, weapon and energy, and opens the attempt. Walking and watching are free. The server replays
the shot against the opened attempt. Approaches that lose the animal before it is possible to raise a weapon cost
no energy. Prompts are limited to the existing weapon control when there is a target in range and the shot controls
once it is raised.

### Spotting with binoculars

Buy binoculars once for 150 Gold under **Hunting** at the General Store. That farm keeps them even without a weapon.
In Deep Woods, tap the binoculars or press the left stick in on a controller. Drag the view or
pan with the movement keys or stick. Tap a visible
animal to mark it, or centre the dot and press **Mark animal** or Use. Lowering the binoculars brings back the
ordinary view. One animal stays marked, and if it goes behind cover, the marker fades at its last visible position.

The equipped bow or rifle becomes available when the marked animal is in range and clear of cover. The **Too far**
cue follows the selected weapon. Raise the weapon to take a closer look at that same animal, or clear the mark to
use the ordinary nearest-animal shortcut. You can still tap an animal directly without using binoculars.

### Playtest and next work

- Walk from the Homestead gate with empty hands. Find small-game tracks and spot movement in the warren without
  opening a menu. Repeat at night and in rain with a bow, then let the band pass and walk back out.
- Try both routes into Birch Meadow on a phone. At default zoom, check that prints can be seen before the animal
  and that the canopy doesn't hide the alternative route. Spook a band and see whether its next prints read clearly.
- Walk to the pool, turn back by the creek, and check how the new landmarks read on the Map sheet. Raise both weapons
  in a playtest and compare species, facing and initial motion before and after the camera change.
- After that tuning pass, prototype actual travel between feeding and watering grounds and persistent habitat pressure.
  Test optional high-contrast signs if prints prove difficult to read on a small screen.

## Taking the shot

**Two weapons, both bought.** Nobody starts with one. The Store sells them under Hunting.

| Weapon | Price | Needs | Takes | How it shoots |
|---|---|---|---|---|
| Bow and arrows | 250 Gold | Nothing | Small game and deer | No scope. Hold to draw, drag the pins, let go. Much closer |
| Rifle | 1,500 Gold | Hunting level 4 | Everything | Scope. Far off, flatter, less wind |

**Raising it** is up to you, at any moment of the stalk: the weapon's key on a phone, the Use key on desktop, or a tap or
click on the animal you want. The key selects the nearest visible adult in range and dims when none is available. A direct tap can still select a young one.
## From the trail to the shot

The animal keeps its direction and what it was doing when you raised the weapon. Pick one in mid-stride and
it keeps walking. A lookout watches, then moves. A grazing animal gives you a longer opening after a quiet
stalk. Below 45 on the approach it starts lifting its head after just 0.6 seconds.

Read the leaves before you pick a spot. The same wind carries your scent and pushes the shot. A headwind keeps
scent behind you and eliminates sideways drift. A tailwind also eliminates drift but can give you away. Moving
around the animal changes the crosswind. A dash beside the range means no sideways drift. Reduced motion
shows a short trail of fading leaves beside the farmer.

**Call** or **C** whistles once before the first shot. Line up first. The animal reacts after 280 ms, stops
where it is and listens. A fox gives you 1.65 seconds once it stops, a deer 2.15 and a bear 2.45. The amber
ring runs down until it bolts. Allow for travel time, especially with the bow. Calling commits you to this
clearing. You can still lower the weapon, let a young animal pass or leave without firing.

![The brief stop after a whistle, captured in Chromium at 667 × 375](screenshots/stackacres-hunt/whistle.png)

When the animal gets away before a shot, the game offers a free practice retry. After a shot, rewind to
see the whistle and the animal's response. Retrying keeps the original approach and gives you the whistle back.

**The wide view.** The clearing as he sees it, rifle low. Range and wind sit at the top. **Lower** steps back out: off
the scope first, then back to the stalk. You can return to the stalk until you whistle or fire.

**The scope.** Raise it and the picture narrows to the glass.

- It wanders as he breathes. Holding a breath steadies it for a few seconds, then it shakes worse than before.
- Past 100 yards the bullet drops. The marks under the crosshair are where to hold at 150 and 200.
- The wind carries the bullet. The chevrons by the range say which way and how hard.
- A walking animal has to be led.
- A miss while the animal is still there gives one more shot. Once it has left, the hunt ends.

**Controls.** Phone: drag to aim, then Fire, Hold Breath and Lower. Desktop: move the mouse to aim, left click to fire,
right click to lower, Shift to hold breath. The Use key raises and fires, and the arrow keys aim.

A clean shot drops the animal, he lowers the rifle to look, and then the score comes up.

**The bow** has no scope. He stays on his own eyes. The red dot is good to 20 yards and the two pins under it are 30 and
40. A draw shorter than 0.6 seconds looses nothing, and one held too long starts to shake. Letting go over **Lower**
lets the string down and puts the pins back where they were.

**Practice the shot** is free from the Far Field guide and Ray's Shop. The white oval marks the lungs, as it does with
**Easy aim**. Only practice shows a gold ring for the impact after wind and drop. The animal can move during flight.
Start on a buck. On the result card, **Retry** repeats the same range, wind and movement. Pick another animal and
press **Try** for a fresh clearing. The bow offers eight species and the rifle all eleven.

## After the shot

[Way of the Hunter](https://wayofthehunter.thqnordic.com/) lets players rewind a shot.
[theHunter: Call of the Wild](https://callofthewild.thehunter.com/en/about) gives memorable hunts a place in a trophy lodge.
The question for StackAcres was what a player can learn from a miss and keep from a good hunt.

**Shot review** stays open until dismissed. Pick either shot and drag the slider back through the last fraction of a
second. The animal follows the same path it took in the clearing. The white cross appears at release, the gold dot
at arrival. A gold arrow points to an impact beyond the frame. The dotted line shows the difference between aim
and arrival. Earlier hand positions are never recorded. A late shot has no impact marker.

**Retry free** opens the same adult, range, wind, skill, weapon and movement in practice, without another tag or
energy charge. It starts at the beginning of the clearing. A shot at a young animal offers practice on an adult.
Practice ends quickly so players can make small adjustments between attempts.

![Bow shot review at 667 × 375](screenshots/stackacres-hunt/shot-review.png)

**Field journal** opens from the Field guide in the Far Field. Pick any of the eleven animals to see its habits, active hours
and tag requirement, then practise directly with an eligible weapon. The journal keeps each species' best combined
score and weapon in this browser, keyed by profile and farm slot. Only a server-confirmed harvest qualifies.
There is no backfill or cross-device sync. The journal grants no items, XP or unlocks.

![Field journal at 667 × 375](screenshots/stackacres-hunt/field-journal.png)

These are isolated Chromium renders with a sample harvest. Browser checks used emulated touch to miss twice, inspected
each shot, and used scripted hits and a simulated server response to check retries and reopening. The actual server
rules run separately in Vitest. `tests/e2e/stackacres-hunt.spec.ts` plays a bow hunt on
the full farm against the real server, from the trail to the meat in the barn. It skips the walk along the prints. An
unaided hunt on a physical phone remains to be checked.

## Good shots and bad ones

The bullet is tested against the pixels of the frame that is on screen when it arrives, so what looks like a gap between
the legs is one. What it goes into is decided by where it is on the body.

| Where the bullet goes | What happens |
|---|---|
| Heart, low behind the front leg | Prime cut and a little more XP |
| Lungs, round the heart | Meat, pelt and XP |
| Spine, along the top of the back | Meat, pelt and XP, at a lower score |
| Liver, gut, shoulder, haunch, leg, head, neck or tail | A bad shot. It runs off hurt |
| Any hit on a fawn, calf, cub, piglet or kit | A bad shot |
| Past it | A miss. One more round at an animal that is now listening |

If the animal has already moved off when the shot arrives, the score card says **Too late** and shows it leaving.
The bow and rifle use the same arrival check. A shot that passes a reachable animal still gets a direction.

A bad shot brings home nothing and earns no XP. For big game the Hunting Tag is spent, and the woods go quiet for five
minutes instead of one. The score card shows the animal as it stood, a mark where the bullet went in and what it struck.
No blood is drawn.

`lib/stackacres/hunt-anatomy.ts` holds the organs. `lib/stackacres/hunt-sprites.ts` holds the silhouettes, and the
packer writes it from the art, so a redrawn animal brings its own hit shape.

## The animals

| Animal | Tag | Weapon | Meat | Pelt | About most |
|---|---|---|---|---|---|
| Rabbit | No | Either | 1 | 0 | Day |
| Squirrel | No | Either | 1 | 0 | Day |
| Turkey | No | Either | 1 | 0 | Day |
| Pheasant | No | Either | 1 | 0 | First and last light |
| Raccoon | No | Either | 1 | 0 | Night |
| Fox | No | Either | 0 | 1 | First and last light |
| Coyote | No | Either | 0 | 1 | Night |
| Deer | Yes | Either | 3 | 1 | First and last light |
| Boar | Yes | Rifle | 5 | 1 | Night |
| Elk | Yes | Rifle | 5 | 1 | First and last light |
| Bear | Yes | Rifle | 4 | 2 | Day |

Deer, boar, elk, bear and rabbits travel with young. A boar or a bear put up from too close comes at him.

## How it ties into the farm

**Gold leaves** when a weapon is bought, once each, and when a Hunting Tag is bought. **No Gold enters** in a hunt. Game
meat and pelts go where they went before. Energy per hunt, tags and prime cuts are all as they were.

A tag can be lost to a bad shot. A fox or coyote brings a pelt, which sells for a little more than the one meat a rabbit
does, so an average hunt with no tag is worth about a tenth more than before. No tagged animal is worth more than a boar.

## Who decides

- `buy-hunting-weapon`: the server charges once and records it on `homestead_hunt`.
- `start-hunt` validates the habitat and time of the selected band and the owned weapon before spending energy.
  The server derives the band species and seed and keeps the weapon with the attempt for replay.
- `lib/stackacres/hunt-band.ts` moves the band in the browser. It reports the animal’s opening pose and facing
  and one of 16 approach bearings. The server checks those inputs and derives wind from the attempt seed.
  It does not independently simulate the map walk.
- `lib/stackacres/hunt-shot.ts` is the whole shot as arithmetic on the seed. The browser plays it. `take-shot` sends when
  breath was held, when the trigger went, where the rifle pointed and whether it was a young one, and **the server plays
  the same shot again**. Only the first shot can include a whistle time, up to its release.
- The stalk score comes from the browser, so it is held between 0 and 100 and affects range, movement and sway.
- Before firing, **Leave** cancels that trail by its attempt ID. After firing, **Leave** or Escape gives up any unused
  shot and submits the shots already released, including one still in flight. Practice remains free.

`20261228013432_stackacres_hunting_weapons.sql` adds `has_bow` and `has_rifle`.

## Art and sound

Eighteen kinds of animal drawing, the trees, undergrowth, rifle and bow were generated with Higgsfield and cut into pixel sprites by
`art/stackacres-td/hunting/pack.py`. The map and the scope use the same animals. The shots and the bolt are StackDead's
CC0 samples. The whistle is a short pitch sweep through the farm sound effects mixer.

On the map an animal going up or down is drawn from the front or the back. Those come from one standing drawing of each,
and `pack.py` makes the steps by drawing up one side's legs and then the other's. The scope stays side on, since the
animals there only cross left and right.

## Next, to prototype

None of these is built.

- Animals known by sight: a buck with a torn ear that comes back.
- Animal size and cross-device history in the field journal.
- Woods that grow wary when hunted too often.
- Scent lures and blinds bought or crafted on the farm.

The first three are in the [roadmap](stackacres-living-world-roadmap.md).

## Watch in playtests

- Is 250 then 1,500 the right climb? Is the bow too hard to get close with?
- Does a first-time player find the bow without being told?
- Is a bad shot understood, and does five quiet minutes feel fair?
- Do they work out holding high for range and into the wind from the marks and the miss words?
- Is the scope's wander fair on a small phone?
- Does a hunt take long enough to feel like a hunt, and short enough to do again?
- Real phone: frame rate, thumb reach and the rifle's sound.
