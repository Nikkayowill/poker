/**
 * The Homestead's districts: their names, colours and extents in world units.
 *
 * World units are the ones ./world.ts, ./yard.ts and saved farms use. The map
 * the player walks is drawn top-down by lib/stackacres-td, so these bounds
 * place data, not pictures.
 *
 * ./world.ts imports this module, so take only types back from it here.
 */

import type { WorldPoint, WorldRect } from "./world";

export const ZONE_IDS = ["farmstead", "henhaven", "oxfields", "wallow"] as const;

export type ZoneId = (typeof ZONE_IDS)[number];

export interface ZoneDef {
  id: ZoneId;
  /** What the player calls it. */
  label: string;
  /** One line, for the destination strip and the arrival banner. */
  blurb: string;
  /** The district's extent in world units. This is a soft edge, not a fence:
   *  nothing stops the camera crossing it, and it is never drawn as a
   *  rectangle on the ground -- the fenced grow area inside it (see
   *  world.ts's `GROW_AREA`) is the only ground art a district paints. */
  bounds: WorldRect;
  /** The district's own colour. Used for exactly one thing: the little
   *  swatch dot beside its name on the signpost (`stackacres-destinations.tsx`),
   *  kept honest against `52-stackacres.css`'s own `--sa-zone-*` tokens by
   *  zones.test.ts. There used to be a whole tiled ground wash painted in
   *  this colour too (`zoneGroundTiles`/`paintZoneGround`) -- deleted
   *  outright, not tuned further: even after replacing its per-tile
   *  randomness with smoothed noise (see git history), a translucent tile
   *  grid over grass still read as a patch of ugly brown squares, and the
   *  fenced grow area already gives each district a real, solid-coloured
   *  floor where it actually matters. */
  swatchColor: number;
  /**
   * Where the road arrives, in world units -- the point the camera aims at
   * when the player picks this destination, and the end of the path that
   * leads here. Deliberately NOT the rect's centre: arriving at the gate and
   * seeing the district laid out beyond it reads as a place, where landing
   * in the dead middle of one reads as a teleport.
   */
  approach: WorldPoint;
}

/** The districts.
 *
 * Sizes are all comparable to the plot ladder's own 320x320 footprint -- one
 * farm-sized place each. Bigger than that and the walk across is longer than
 * the interest in it; smaller and it reads as a prop, not a destination.
 *
 * The gaps between districts are deliberate and never closed: woodland still
 * grows in them, so a district is arrived AT rather than blended into, and
 * the road is what carries you across. */
export const STACKACRES_ZONES: Readonly<Record<ZoneId, ZoneDef>> = {
  // Riverside Village on the proposal. The house, the barn, the pond, Ray,
  // the greenhouse and the windmill -- the densest place
  // on the map, and the one the proposal does not actually draw, since it
  // shows barns inside the pens instead. Sited where the village is so the
  // pond stays on its west verge exactly as it always has.
  //
  // 2026-09-08: the Grand Farm merged into this district outright -- one
  // district, one id, no fence between the yard and the Crop Fields. Its
  // rect is the union of the yard's own footprint (still 420x470, still a
  // rigid body -- yardRect(20, -60, 420, 470)) and ./yard.ts's own
  // `CROP_FIELD` (512 square), restated as a literal because world.ts
  // value-imports this module, so the reverse would read a constant before
  // world.ts finished evaluating.
  farmstead: {
    id: "farmstead",
    label: "The Homestead",
    blurb: "Home base -- the barn, the pond, the yard and the Crop Fields.",
    bounds: { x: -700, y: -256, width: 956, height: 512 },
    // Matches --sa-grass: the farmstead's swatch defers to the grass
    // painter's own fill rather than naming a colour of its own, since it
    // paints no ground wash to have a colour for any more.
    swatchColor: 0x6dbf50,
    approach: { x: -320, y: 0 },
  },

  // EVERY DISTRICT BELOW IS ITS PEN PLUS 16 (2026-09-09, the Grid Bench
  // layout). The bench packs the pens on a 32-unit cell lattice with
  // one-cell roads between them and nothing else, so a district's bounds
  // here reach exactly to the centreline of the road on each side and
  // neighbours meet there. The pens themselves are ./world.ts's `GROW_AREA`. An
  // `approach` is a point four units inside the pen on its road side.

  // Hen Haven. On the north road (y -288..-256), over the beds' west third.
  // Never locked: the hen is the only stock a new farm can afford, so gating
  // it would leave a first afternoon with no move in it.
  henhaven: {
    id: "henhaven",
    label: "Hen Haven",
    blurb: "Straw, low fences, and every Hen Coop you keep.",
    bounds: { x: -208, y: -432, width: 160, height: 160 },
    swatchColor: 0xe0c96a,
    approach: { x: -128, y: -292 },
  },

  // Cattle Pasture. On the south road (y 256..288), under the beds' east
  // half. Heavy, rustic, worked: ploughed furrows, hitching posts, cattle.
  oxfields: {
    id: "oxfields",
    label: "Cattle Pasture",
    blurb: "Ploughed furrows, hitching posts, and the cattle you keep here.",
    bounds: { x: -16, y: 272, width: 224, height: 224 },
    swatchColor: 0x7a5a34,
    approach: { x: 96, y: 292 },
  },

  // The Fold. On the east road (x 256..288), level with the beds' top. Wet,
  // low and shaded: the mud wallow, a shade canopy, and the Sheep Pens.
  //
  // The proposal calls this Hog Hollow and draws pigs in it. The label stays
  // "The Fold" until there is a pig: the stock is keyed `pig` but labelled
  // "Sheep Pen" and drawn with sheep.png, for the reason ./catalogue.ts
  // states in its own comment ("Draw a pig and this one line goes back").
  // Renaming only the district would leave a Sheep Pen standing in Hog
  // Hollow, which is worse than either name on its own.
  wallow: {
    id: "wallow",
    label: "The Fold",
    blurb: "A shaded mud hollow, and the Sheep Pens that live in it.",
    bounds: { x: 272, y: -272, width: 160, height: 160 },
    swatchColor: 0x54402c,
    approach: { x: 292, y: -192 },
  },
};

/** The three livestock pens: each one IS its whole district's grow area (world.ts's
 *  `GROW_AREA`), unlike the Crop Fields, a bench of beds inside the farmstead. */
export const PEN_ZONE_IDS: readonly ZoneId[] = ["henhaven", "oxfields", "wallow"];

/* ------------------------------------------------------------------ */
/* The Long Meadow's grass                                             */
/* ------------------------------------------------------------------ */

/** How long one level of grass takes to grow back. Three levels is a little
 *  under half an hour from bare to waist-high: long enough that a mown
 *  swathe is still visibly yours when you come back from the ox fields,
 *  short enough that the meadow is never permanently bald. */
export const MEADOW_REGROW_MS = 9 * 60 * 1000;

/** How wide a swing of the scythe cuts, in world units, either side of the
 *  line the finger drew. A little over a tile, so a single straight drag
 *  leaves an unbroken swathe rather than a dotted line.
 *
 *  The Scythe's reach. The Mower cuts a multiple of it -- see ./cutters.ts. */
export const SCYTHE_REACH = 20;
