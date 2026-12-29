/** Where each outdoor area sits on the read-only world map, and where the farmer is on it. */

import overview from "@/public/stackacres-td/map/overview.json";

export type MapAreaId = "city" | "roadside" | "homestead" | "empire" | "thicket";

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
  labels: { door?: string; text: string; x: number; y: number }[];
  gates: { to: string; x: number; y: number }[];
}
const DATA = overview.areas as Record<MapAreaId, AreaData>;

interface PlacedArea {
  id: MapAreaId;
  name: string;
  left: number;
  top: number;
  width: number;
  height: number;
  labels: Label[];
}

interface MapLayout {
  width: number;
  height: number;
  areas: PlacedArea[];
}

const GAP = 12;

function gateOf(from: MapAreaId, to: MapAreaId): { x: number; y: number } {
  const gate = DATA[from].gates.find((g) => g.to === to);
  if (!gate) throw new Error(`${from} has no gate to ${to}`);
  return gate;
}

interface Label {
  door?: string;
  text: string;
  left: number;
  top: number;
}

const labelWidth = (text: string) => text.length * 5.5 + 10;
const LABEL_HEIGHT = 13;
/** The area's own name sits in its top left corner, in bigger type. */
const TITLE = { left: 4, top: 4, letter: 7, padding: 12, height: 18 };

/** Moves labels up or down, whichever is nearer, until none covers another or the area's name. */
function spread(labels: Label[], title: string): Label[] {
  const nameWidth = title.length * TITLE.letter + TITLE.padding;
  const taken = [{ left: TITLE.left + nameWidth / 2, top: TITLE.top + TITLE.height / 2, width: nameWidth, height: TITLE.height }];
  return [...labels].sort((a, b) => a.left - b.left).map((label) => {
    const box = { left: label.left, top: label.top, width: labelWidth(label.text), height: LABEL_HEIGHT };
    const covered = () => box.top < TITLE.top + LABEL_HEIGHT / 2
      || taken.some((t) => Math.abs(t.left - box.left) < (t.width + box.width) / 2 && Math.abs(t.top - box.top) < (t.height + box.height) / 2);
    for (let moved = 1; covered(); moved++) box.top = label.top + (moved % 2 ? -1 : 1) * Math.ceil(moved / 2);
    taken.push(box);
    return { ...label, top: box.top };
  });
}

const NOTE = { width: 28, below: 16, height: 14 };

/** Whether "You" fits under the farmer's pin without covering a place's name. */
export function pinNoteFits(layout: MapLayout, at: { left: number; top: number }): boolean {
  return !layout.areas.some((area) => area.labels.some((label) =>
    Math.abs(area.left + label.left - at.left) < (labelWidth(label.text) + NOTE.width) / 2
    && Math.abs(area.top + label.top - (at.top + NOTE.below)) < (LABEL_HEIGHT + NOTE.height) / 2));
}

export function mapExtent(): { w: number; h: number } {
  const { width, height } = layoutMap(1);
  return { w: width, h: height };
}

export function layoutMap(px: number = overview.px): MapLayout {
  const gap = Math.min(GAP, px * 3);
  const size = (id: MapAreaId) => ({ w: DATA[id].w * px, h: DATA[id].h * px });
  const spots = new Map<MapAreaId, { left: number; top: number }>();
  spots.set("homestead", { left: 0, top: 0 });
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
    labels: spread(DATA[id].labels.map((l) => ({ door: l.door, text: l.text, left: l.x * px, top: l.y * px })), MAP_AREA_NAMES[id]),
  }));
  return {
    width: Math.max(...areas.map((a) => a.left + a.width)),
    height: Math.max(...areas.map((a) => a.top + a.height)),
    areas,
  };
}

export function pinPoint(layout: MapLayout, pin: MapPin, px: number = overview.px): { left: number; top: number } {
  const area = layout.areas.find((a) => a.id === pin.area);
  if (!area) return { left: 0, top: 0 };
  return { left: area.left + Math.min(area.width, Math.max(0, pin.x * px)), top: area.top + Math.min(area.height, Math.max(0, pin.y * px)) };
}
