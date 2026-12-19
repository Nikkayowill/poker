/**
 * Where each outdoor area sits on the world map, and where the farmer is on it.
 *
 * The map is read-only: you look at it, you do not travel by it. The areas are laid out the way their gates
 * join up (the sizes, labels and gates come from public/stackacres-td/map/overview.json, which
 * art/stackacres-td/limezu/overview.py writes from the real area files), so the picture is the world: the
 * City, then the Country Road, then the Homestead, with the Far Field to its east and the Deep Woods up its
 * north trail.
 */

import overview from "@/public/stackacres-td/map/overview.json";

export type MapAreaId = "city" | "roadside" | "homestead" | "empire" | "thicket";

/** The farmer on the map: the outdoor area and the spot in it, in tiles. A room reports the door it is behind. */
export interface MapPin {
  area: MapAreaId;
  x: number;
  y: number;
}

export const MAP_AREA_NAMES: Readonly<Record<MapAreaId, string>> = {
  city: "Town Square",
  roadside: "Country Road",
  homestead: "The Homestead",
  empire: "The Far Field",
  thicket: "The Deep Woods",
};

interface AreaData {
  w: number;
  h: number;
  labels: { text: string; x: number; y: number }[];
  gates: { to: string; x: number; y: number }[];
}
const DATA = overview.areas as Record<MapAreaId, AreaData>;

export interface PlacedArea {
  id: MapAreaId;
  name: string;
  /** Top left and size, in map pixels. */
  left: number;
  top: number;
  width: number;
  height: number;
  labels: { text: string; left: number; top: number }[];
}

export interface MapLayout {
  width: number;
  height: number;
  areas: PlacedArea[];
}

/** Map pixels between neighbouring areas, enough to show a road or a trail between them. */
const GAP = 12;

function gateOf(from: MapAreaId, to: MapAreaId): { x: number; y: number } {
  const gate = DATA[from].gates.find((g) => g.to === to);
  if (!gate) throw new Error(`${from} has no gate to ${to}`);
  return gate;
}

/** A label's drawn width, near enough for keeping neighbours apart. */
const labelWidth = (text: string) => text.length * 5 + 8;
const LABEL_HEIGHT = 12;

/** Slides a label down until it clears the ones already placed, so a row of shops stays readable when the map is small. */
function spread(labels: { text: string; left: number; top: number }[]): { text: string; left: number; top: number }[] {
  const placed: { text: string; left: number; top: number }[] = [];
  for (const label of [...labels].sort((a, b) => a.left - b.left)) {
    let top = label.top;
    while (placed.some((p) => Math.abs(p.left - label.left) < (labelWidth(p.text) + labelWidth(label.text)) / 2 && Math.abs(p.top - top) < LABEL_HEIGHT)) top += LABEL_HEIGHT;
    placed.push({ ...label, top });
  }
  return placed;
}

/** How many map tiles the whole map spans across and down, before any scale is chosen: what a scale has to fit. */
export function mapExtent(): { w: number; h: number } {
  const { width, height } = layoutMap(1);
  return { w: width, h: height };
}

export function layoutMap(px: number = overview.px): MapLayout {
  const gap = Math.min(GAP, px * 3);
  const size = (id: MapAreaId) => ({ w: DATA[id].w * px, h: DATA[id].h * px });
  const spots = new Map<MapAreaId, { left: number; top: number }>();
  spots.set("homestead", { left: 0, top: 0 });
  /** Puts `id` beside `of` with their shared gates level (side), or above it with them lined up (above). */
  const beside = (id: MapAreaId, of: MapAreaId, side: "left" | "right") => {
    const at = spots.get(of)!;
    const mine = gateOf(id, of);
    const theirs = gateOf(of, id);
    const left = side === "right" ? at.left + size(of).w + gap : at.left - size(id).w - gap;
    spots.set(id, { left, top: at.top + theirs.y * px - mine.y * px });
  };
  beside("roadside", "homestead", "left");
  beside("city", "roadside", "left");
  beside("empire", "homestead", "right");
  {
    const at = spots.get("homestead")!;
    const mine = gateOf("thicket", "homestead");
    const theirs = gateOf("homestead", "thicket");
    spots.set("thicket", { left: at.left + theirs.x * px - mine.x * px, top: at.top - size("thicket").h - gap });
  }
  const minLeft = Math.min(...[...spots.values()].map((s) => s.left));
  const minTop = Math.min(...[...spots.values()].map((s) => s.top));
  const areas: PlacedArea[] = [...spots.entries()].map(([id, spot]) => ({
    id,
    name: MAP_AREA_NAMES[id],
    left: spot.left - minLeft,
    top: spot.top - minTop,
    width: size(id).w,
    height: size(id).h,
    labels: spread(DATA[id].labels.map((l) => ({ text: l.text, left: l.x * px, top: l.y * px }))),
  }));
  return {
    width: Math.max(...areas.map((a) => a.left + a.width)),
    height: Math.max(...areas.map((a) => a.top + a.height)),
    areas,
  };
}

/** Where the pin goes, in map pixels from the layout's top left. */
export function pinPoint(layout: MapLayout, pin: MapPin, px: number = overview.px): { left: number; top: number } {
  const area = layout.areas.find((a) => a.id === pin.area);
  if (!area) return { left: 0, top: 0 };
  return { left: area.left + Math.min(area.width, Math.max(0, pin.x * px)), top: area.top + Math.min(area.height, Math.max(0, pin.y * px)) };
}

export const MAP_PX = overview.px;
