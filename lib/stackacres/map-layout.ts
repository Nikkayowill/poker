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
  labels: { text: string; x: number; y: number }[];
  gates: { to: string; x: number; y: number }[];
}
const DATA = overview.areas as Record<MapAreaId, AreaData>;

export interface PlacedArea {
  id: MapAreaId;
  name: string;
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

const GAP = 12;

function gateOf(from: MapAreaId, to: MapAreaId): { x: number; y: number } {
  const gate = DATA[from].gates.find((g) => g.to === to);
  if (!gate) throw new Error(`${from} has no gate to ${to}`);
  return gate;
}

const labelWidth = (text: string) => text.length * 5 + 8;
const LABEL_HEIGHT = 12;

function spread(labels: { text: string; left: number; top: number }[]): { text: string; left: number; top: number }[] {
  const placed: { text: string; left: number; top: number }[] = [];
  for (const label of [...labels].sort((a, b) => a.left - b.left)) {
    let top = label.top;
    while (placed.some((p) => Math.abs(p.left - label.left) < (labelWidth(p.text) + labelWidth(label.text)) / 2 && Math.abs(p.top - top) < LABEL_HEIGHT)) top += LABEL_HEIGHT;
    placed.push({ ...label, top });
  }
  return placed;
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
    labels: spread(DATA[id].labels.map((l) => ({ text: l.text, left: l.x * px, top: l.y * px }))),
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
