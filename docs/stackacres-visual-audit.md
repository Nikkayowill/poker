# StackAcres visual audit

Pass of 30 December 2026, on `claude/upbeat-carson-04hs6k`. Companion notes:
[art direction](stackacres-art-direction.md) and [audio audit](stackacres-audio-audit.md).

## How it was checked

A local practice farm (`pnpm practice`) driven by Playwright in headless Chromium, with the dev hooks
`setClock`, `placeFarmer`, `setRainy`, `setSky` and `setEmpireBuildings`. Frame rates come from software rendering.
Nothing here was checked on a physical phone, played by hand, or listened to.

**Locations:** Homestead, town, Country Road, Deep Woods, farmhouse, workshop, general store, grocery,
restaurant, gym, lounge, post office, grain elevator, sale barn, empire yard. The bakery floor, the greenhouse
and the coop were not captured. The `barn` interior has no way in that I found, and forcing it with the dev hook
throws in `enterArea`, on `main` too.

**Times and weather:** Homestead and town at 05:30, 07:00, 12:00, 17:00, 18:48, 20:00, 23:00, and in rain at 12:00
and 21:00. Interiors at midday, several at night. Later passes added the town through dusk (18:40 to 21:00), the
small hours (22:00 to 03:00) and dawn (04:30 to 07:30); every part of town at 23:00; a storm, snow, frost and a
heatwave at noon; and each season at noon. A game day is 15 real minutes, so all of these go by while playing.

**Screen sizes:** 844×390, 932×430, 1366×768 and 1920×1080 show the farm. 375×667, 390×844, 430×932 and 768×1024 show
the "turn sideways" screen, which is the designed portrait behaviour. No page errors at any of the eight.

## Strengths

- The LimeZu sheets are consistent and dense. Town frontages and the newer interiors read as real places.
- Layered daylight (tint, shafts, cloud shade, lit canopies), wind, critters and chimney smoke were already there.
- Harvest and tool feedback, see-through buildings and the dissolve between areas were already good.

## Problems confirmed, and what changed

### Light at night

| Problem | Change |
|---|---|
| At night, "windows" glowed as round blobs on roofs and signs, and the glass itself stayed dark | The glass is found in each building's own art and lit in its own shape, with a soft pool on the ground (`night-windows.ts`, `window-glass.ts`) |
| Six window lights hung a round glow on shuttered houses, a balcony rail and the mill | A window with no glass to light stays dark |
| Orange slivers glowed on Lena's blue iron house and the mill barn, where glints were taken for glass | Anything under 3 px across is not a pane |
| Olive's House stayed dark: its glass is the slate of its walls, so colour could not find it | Its windows are marked by hand (`MARKED_WINDOWS` in `night-windows.ts`). The chapel's rose window, in panes too small to pass, is marked the same way |
| The fire engine parked in the station had a lit windscreen, and the plaque on the step glowed | Marked as not windows (`NOT_WINDOWS`) |
| A glow floated in the Homestead yard with no lamp under it | Removed from the area and from `homestead.py` |
| The two pier lanterns threw their light on bare grass 40 px below | A map light can say how far below it the ground is (`drop`) |
| The light of a placed campfire fell 32 px below the fire | Placed lamps and fires light the ground where they stand |
| Lit windows, ground light and a placed lamp's glow showed through a barn or silo built in front of them | A piece the player sets down hides the light behind it, and the light returns when the piece is moved |
| Every window and lamp in town came on together, in step with the clock | Each room and lamp has its own moment (`lightsAt` in `daylight.ts`): the town lights up window by window from about 19:00, and goes dark in the same order at dawn |
| All 21 lit street lamps and signs switched on at 18:00 sharp and off at 07:00 | Each comes on up to 45 minutes later and goes off up to 30 minutes earlier, by where it stands (`ownHours`) |
| Every house in town was lit from dusk to dawn | Each room in a town house goes dark at its own bedtime, 22:30 to 01:30, and is lit again from 05:00 to 06:30. About one in six stays on all night. Shops, the inn, the stations and the farmhouse keep their lights (`bedtimeAt`) |
| Rooms at night had a cold lavender wash under lit lamps, while the same windows glowed amber from the street | Indoor night light is warm and a little dim (`INDOOR_NIGHT` in `daylight.ts`). A taste call that touches every room: easy to revert |
| Indoor lamp glows were strong orbs | Turned down to 55% |

### Rain and what it leaves

| Problem | Change |
|---|---|
| Sun shafts and sunlit treetops showed through rain | Rain cools the light, hides shafts and canopy light, and turns lamps on |
| A game day is 15 real minutes, so rain began and ended at 06:00 in front of the player, at a stroke: grey sky, drops and lamps all at once | The weather turns over six seconds. Sky, light, drops, puddles and sun shafts fade together. Walking into a place where it already rains, it is simply raining |
| After a night's sleep into a wet day, the farmer woke dry and watched the rain fade in | Weather set while the screen is dark is simply there on waking |
| Rain fell at one unchanging rate | It comes in waves, between a little over half strength and full, over ten to twenty seconds. |
| Rain landed on a pond exactly as it did on a path | A drop on open water spreads as a ring |
| Rain left the ground looking dry | Small puddles collect on bare earth and paving, always on the same tiles, and drops ring in them. Never on beds, grass or under anything |
| Puddles vanished with the last raindrop | They outlast the rain: a wet day leaves them standing at dawn and they dry over the next two and a half game hours, in every area alike (`puddlesStanding`) |
| Footsteps in rain left nothing | Small splash at the farmer's feet |
| A room looked the same on a wet day as on a dry one | Indoors in rain is a shade dimmer with the lamps on low. Slight |

### Daylight

| Problem | Change |
|---|---|
| Sunset looked much like midday; midday shafts washed out paving | Warmer late-afternoon keys, fainter shafts, fainter still on city paving |
| The Deep Woods were lit exactly like the open yard | Sun shafts are 40% heavier there, as through a canopy (`AREA_RAYS`) |

### Small life

| Problem | Change |
|---|---|
| Butterflies, birds and fireflies flew in rain, and birdsong played | Fliers take cover; drips replace birds, crickets and owls |
| Butterflies, the dragonfly and fireflies blinked out at their hour and when rain began | They fade over about two seconds |
| Street lamps at night were still pictures | Two moths circle each lit street lamp. None in rain, at fires, indoors or with reduced motion |
| Dawn looked like any other hour on the water | Thin mist lies on ponds and the creek from before first light and is gone by 08:00. None in rain or with reduced motion |
| Placed fires burned without a spark | Three sparks climb off each campfire and cooking fire after dark. Faint by design |

### Feel and sound

| Problem | Change |
|---|---|
| Dust, chips and sparks ignored reduced motion | They respect it |
| One sound could be asked for twice in the same instant | Repeats within 45 ms are dropped |

Lit windows are cut away behind people and fade with a see-through house. Player-placed lamp posts, lanterns and
fires get the same ground pool, and it goes when the piece is moved or stored.

### The forecast, shown

The game already works out a forecast for every day (`lib/stackacres/weather.ts`): four seasons of 14 days, a
temperature, and a condition of Fair, Rain, Storm, Frost or Heatwave. It decides how crops fare and it is printed in
the forecast table. The map showed none of it except "rain or not". Nothing below changes a rule; it only draws what
was already true (`lib/stackacres-td/sky.ts`).

| The forecast says | The map now shows |
|---|---|
| Storm | Half again as many drops, faster and at twice the slant, under a darker sky: dark enough at midday that most windows and the street lamps come on. Four pale streaks of wind cross the view, and falling leaves are blown the same way. Drips come closer together |
| Rain at or below 0°C | Snow: slow, pale flakes that sway as they fall, with no splashes and no dripping sound. It settles in small white drifts on paths, paving and grass, which lie through the next morning and melt as puddles dry |
| Frost | A rime of white specks lies on about a third of the open grass from before dawn and is gone by 10:00, with points that glint among it. The farmer's breath shows, and so does that of every townsperson in view, each in their own time (it is hard to see against pale paving). Chimneys smoke nearly twice as hard |
| Heatwave | Harder sun shafts and a slightly warmer, harder light. No chimney smokes, and the farmer's boots raise a little dust from bare earth |
| Any of them | The mark beside the farm clock, which was a sun by day and a moon by night whatever the weather, is the day's sky (`sky-icon.tsx`). Only the fair-weather sun was seen on screen; the others come from the same icon set |
| The season | The length of the day. Noon stays noon and the clock is untouched, but the light draws in about it: in winter dusk comes more than an hour sooner and dawn later, in summer dusk holds off half an hour. Street lamps, lit windows, mist, frost and what flies all go by the light (`sunHour`). Shops and people keep the clock |
| Autumn, winter, summer | A cast on the outdoor light of a few parts in a hundred: warm in autumn, cold in winter. Leaves fall three times as often in autumn and rarely in winter. Butterflies crowd the spring and fireflies the summer nights; autumn has half of each and winter none, nor dragonflies. Morning mist is heaviest in autumn and thin in summer |

How often each comes up, counted over ten game years for three farms from the forecast as it stands: about four days
in five are fair in spring and autumn; about one in eight is rain and one in fifteen a storm. In summer one day in
five is a heatwave. In winter one day in three is frost and one in eleven is snow. So every sky above is something a
player meets, most within their first year, which is about fourteen hours of play.

I tried turning the trees with a seasonal tint and took it out: it turned the Deep Woods' pines brown, since a
tint cannot tell an evergreen from an oak, and the town's trees are drawn another way and did not turn at all.

The trees stay green and roofs stay bare in winter, and the drifts are small patches, not a white ground: real
winter needs seasonal art, which is not in the clone.

## Before and after

Each picture has `main` on top and this branch below, at 932×430.

| | |
|---|---|
| Town at night | ![town night](screenshots/stackacres-visual-polish/town-night.png) |
| Homestead at night | ![homestead night](screenshots/stackacres-visual-polish/homestead-night.png) |
| Sunset | ![sunset](screenshots/stackacres-visual-polish/homestead-sunset.png) |
| Town in rain | ![town rain](screenshots/stackacres-visual-polish/town-rain.png) |
| Rain at night | ![rain at night](screenshots/stackacres-visual-polish/homestead-rain-night.png) |
| Farmhouse at night | ![farmhouse](screenshots/stackacres-visual-polish/farmhouse-night.png) |
| A wet day as it was, then a storm and snow | ![storm and snow](screenshots/stackacres-visual-polish/storm-and-snow.png) |
| A frosty morning | ![frost](screenshots/stackacres-visual-polish/frost-morning.png) |

The town at night is the largest change. Sunset is slight.

## Performance

Headless software rendering at 932×430, two runs each, measured before the rebase onto #1049–#1051.
These compare the branch with its base and say nothing about a real phone.

| Scene | Base fps | Branch fps |
|---|---|---|
| Homestead noon | 28.4 / 28.0 | 28.5 / 28.4 |
| Homestead night | 42.6 / 43.6 | 43.0 / 43.1 |
| Town noon | 41.0 / 41.0 | 41.6 / 41.5 |
| Town night | 55.9 / 56.9 | about 55.4 |
| Town night, rain | 41.5 / 42.9 | 40.9 / 41.1 |

The later effects were measured the same way, town at night, three runs each with moths and puddles on and then off:
night 46.8 / 48.8 / 48.1 fps on against 46.5 / 43.8 / 45.9 off, and night rain 36.6 / 33.9 / 35.6 on against
36.5 / 34.3 / 37.4 off. No difference beyond run-to-run noise. (Absolute numbers are lower than the table because the
machine and `main` both changed between the two sessions.)

Falling weather, town at noon, same method, one run each (two for dry and storm): dry 39.9 and 36.8 fps, rain 33.1,
snow 31.3, storm 28.3 and 31.9. Rain already cost about a sixth of the frame rate in this software renderer before
this work; a storm cost up to a tenth more than rain, and snow about the same as rain.

Everything falling was then moved onto one batched sheet (a Phaser blitter) in place of a separate picture for each
drop. A rainy town went from about 1,780 display objects to 1,520, and against a dry scene in the same run rain now
keeps 89% of the frame rate (83% before), a storm 87 to 89% (71 to 87%) and snow 86%. This is still the first thing
to measure on a phone.

The town at night costs about 380 more display objects (about 1,090 to 1,470) and 36 more textures, one small canvas
per building with windows. Area entry time did not change (about 1.65 s for town). Leaving town and coming back
gave the same object count, so lights are not doubled.

## Still open

- Grocery, restaurant, gym and lounge draw at 1× and look tiny, because room zoom is a whole number. #1058 (phone
  controls and layout) changes room zoom in `camera.ts`, so it is left to that pull request.
- Interiors sit on a flat dark field. A wall shadow or a street edge would frame them.
- Player-built barns, coops and workshops stay dark at night. Their art has no glass (the barn has shutters), so
  there is nothing to light without new drawings.
- Some indoor lamp glows have no drawn fitting under them.
- A lamp's glow still draws over a tree that stands in front of it. Only placed pieces hide light.
- Pale town paving is still very bright at midday.
- Winter keeps green trees and bare roofs. Snow lies in patches, not as a white ground.
- A storm has no thunder and no lightning: there is no sound for one, and a flash is ruled out.
- Breath is hard to see against pale paving.
- The mark on the clock for storm, snow, frost and heat was not seen on screen in each state: the practice farm's
  own forecast decides it. The choice is unit-tested.

## Missing source art

The paid packs are not in the clone, so no sheet could be re-exported. Wanted: lit-window variants of the placeable
buildings, ceiling and table lamp sprites for the interiors, a puddle set, an edge tile for the dark field, and
autumn and winter trees, snow-covered roofs and ground for the seasons the forecast already has.

## Next, by value

1. A measurement on a mid-range Android phone in rain, a storm and snow, now that weather draws the most.
2. Seasonal art: autumn and winter trees and a snow ground. The forecast and the light are ready for it.
3. Real weather audio, from the briefs in the audio audit: rain with body, thunder, snow underfoot.
4. Larger interiors, once #1058 settles room zoom, and frames and fixtures for them.
5. Night art for player-built buildings: a lit window or a lantern by the door.
