/** The Homestead's districts: their names, colours and extents in the world units saved farms use. */

import type { WorldPoint, WorldRect } from "./world";

export const ZONE_IDS = ["farmstead", "henhaven", "oxfields", "wallow"] as const;

export type ZoneId = (typeof ZONE_IDS)[number];

export interface ZoneDef {
  id: ZoneId;
  label: string;
  blurb: string;
  bounds: WorldRect;
  swatchColor: number;
  approach: WorldPoint;
}

export const STACKACRES_ZONES: Readonly<Record<ZoneId, ZoneDef>> = {
  farmstead: {
    id: "farmstead",
    label: "The Homestead",
    blurb: "Home base -- the barn, the pond, the yard and the Crop Fields.",
    bounds: { x: -700, y: -256, width: 956, height: 512 },
    swatchColor: 0x6dbf50,
    approach: { x: -320, y: 0 },
  },

  henhaven: {
    id: "henhaven",
    label: "Hen Haven",
    blurb: "Straw, low fences, and every Hen Coop you keep.",
    bounds: { x: -208, y: -432, width: 160, height: 160 },
    swatchColor: 0xe0c96a,
    approach: { x: -128, y: -292 },
  },

  oxfields: {
    id: "oxfields",
    label: "Cattle Pasture",
    blurb: "Ploughed furrows, hitching posts, and the cattle you keep here.",
    bounds: { x: -16, y: 272, width: 224, height: 224 },
    swatchColor: 0x7a5a34,
    approach: { x: 96, y: 292 },
  },

  wallow: {
    id: "wallow",
    label: "The Fold",
    blurb: "A shaded mud hollow, and the Sheep Pens that live in it.",
    bounds: { x: 272, y: -272, width: 160, height: 160 },
    swatchColor: 0x54402c,
    approach: { x: 292, y: -192 },
  },
};

export const PEN_ZONE_IDS: readonly ZoneId[] = ["henhaven", "oxfields", "wallow"];

export const MEADOW_REGROW_MS = 9 * 60 * 1000;

export const SCYTHE_REACH = 20;
