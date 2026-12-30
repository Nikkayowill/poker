# StackAcres art direction

How the farm should look and move. Sources and export steps are in [the art pipeline](../art/stackacres-td/PIPELINE.md).

## Pixels and tiles

- The map is 16-pixel tiles. Draw at one art pixel per world unit; `public/stackacres-td/common/yard-decor` does.
- Camera zoom is a whole number so pixels stay square. Do not scale a sprite by a fraction to make it fit.
- New art comes from the LimeZu generators in `art/stackacres-td/limezu/`. No vector shapes or emoji stand-ins.
  Soft light is the one exception, and even the ground pool is a stepped pixel ellipse.
- A sprite stands on its feet: origin `(0.5, 1)`, depth equal to the base `y`. Flat things (paths, rugs) go below.

## Light

- The farm clock decides. `lib/stackacres-td/daylight.ts` holds the only hour-to-colour keys.
- One multiply tint over the view. Light is added above it (`DAYLIGHT_DEPTH + 1`). Do not stack more full-screen filters.
- Night outdoors is blue and readable, never black. Indoors it is lamplight: warm and a little dim. Crops, people and tap targets must stay legible.
- Light comes from something drawn: glass, a lamp, a fire. No glow without a source.
- Lights do not switch on together. Each has its own moment in the evening, fixed by where it stands.
- Windows glow in the shape of their glass (`lib/stackacres-td/window-glass.ts` finds blue-grey panes in building
  art). A new building gets this by having a window light and glass in that colour range.
  A building whose glass is another colour needs its panes listed in `MARKED_WINDOWS`.
- Warm light is amber (ground pool `0xff8c2e`, alpha about 0.26). Higher washes out pale paving.
- Rain uses `overcastAt`: cooler, a little darker, lamps at least 0.4, no shafts.
- A game day is 15 real minutes, so players see every change of light and weather happen. Nothing may snap:
  weather turns over `WEATHER_TURN_MS`, and the hour-to-colour keys are eased.

## Weather and seasons

- The map draws the forecast the rules already made. It never invents weather, and nothing drawn changes a crop.
- A sky is one of fair, rain, storm, snow, frost or heat (`sky.ts`). Each differs in something a player can name:
  how hard it falls, whether it lies, what the light does.
- A season is a cast on the light of a few parts in a hundred, never a filter you would notice on its own.
- Two hours exist: the clock's, which shops, people and rules keep, and the sun's (`sunHour`), which the season
  stretches. Anything that follows the light asks for the sun's.

## Movement

- Ambient motion is small, slow and out of step: seed phases from position, not one shared timer.
- Pools are bounded and belong to the area. Rebuild on entry, destroy on exit.
- Weather changes what is out: no butterflies, birds or fireflies in rain.
- Soft shapes (mist, cloud shade, ground light) are stepped into flat bands. No smooth gradients.
- Anything that appears fades in and out where it is. Nothing pops or jumps (`wispAlpha` in `ambient.ts`).
- Nothing ambient takes input or competes with a tap target.

## Characters and animals

- Feet set the depth. Anything drawn over the tint (a lit pane) must be cut away behind whoever stands in front.
- Buildings the farmer walks behind fade; whatever is attached to them fades too.
- Light is drawn above the night tint, so it does not sort by depth on its own. Anything the player can set down
  in front of a light must hide it (`Cover` in `window-glass.ts`).

## Interiors

- Design round the service path: entrance, counter, one focal point, exit.
- Small props go on the native grid and are packed with their furniture. Keep movable decor in its columns.
- Never move fixtures in a way that breaks saved layouts.
- Lamps inside are quiet (55% of the outdoor glow) and should sit on a drawn fitting.

## Interaction feedback

- Answer the tap at once: pose, sound, particle. Never show money or produce the server has not accepted.
- One sound per action. The ambience engine drops a repeat within 45 ms.
- With reduced motion on: no bursts, splashes, shake or dissolve. The state change still shows.
- No flashing.

## Performance

- Build textures once per area, not per frame. Update only what is in view (`city-view.ts`).
- Hundreds of the same small thing (rain, snow) go on one blitter, not one image each: every image is sorted and
  drawn on its own.
- Count objects before and after, and leave and re-enter an area to check nothing doubles.
- A desktop frame rate is not a phone frame rate. Say which you measured.

## Legacy and inconsistent assets

- `buildings` atlas is drawn at twice the map's pixel density and scaled by 0.5, so placed barns and coops look finer
  than the world round them.
- `common/forest.png`, past the edge of outdoor maps, is the one LPC picture left.
- `rich/` and `pixellab/` generators are mostly retired; `rich/` is still a dependency of the Homestead export.
- The `barn` area has art but no way in.
