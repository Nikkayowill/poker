/** What a machine costs to build, and where the player gets each part of it. */

import { inventoryQuantity, type StackAcresInventory } from "./inventory";
import { MACHINE_CATALOGUE, type MachineKind } from "./machines";
import { machineItemNoun, type MachineItemId, type MaterialCost } from "./machine-items";

export type BuildPlace = "Workshop" | "House";

const PLACE: Record<MachineKind, BuildPlace> = {
  mill: "Workshop",
  dairy: "Workshop",
  loom: "Workshop",
  vat: "Workshop",
  feed_silo: "Workshop",
  smelter: "Workshop",
  barn: "Workshop",
  oven: "House",
  stew_pot: "House",
  counter: "House",
  cellar: "House",
  farm_kitchen: "House",
};

const SOURCE: Partial<Record<MachineItemId, string>> = {
  wood: "Chop the trees by the workshop and the house",
  stone: "Break the boulders in the Crop Fields",
};

const GOLD_SOURCE = "Sell your harvest in town. The grain elevator buys grain and the general store buys the rest";

export interface BuildLine {
  label: string;
  have: number;
  need: number;
  met: boolean;
  source: string | null;
}

export interface BuildCost {
  kind: MachineKind;
  name: string;
  place: BuildPlace;
  lines: BuildLine[];
  affordable: boolean;
}

export function costLines(
  goldNeed: number,
  materials: readonly MaterialCost[],
  gold: number,
  inventory: StackAcresInventory,
): BuildLine[] {
  const lines: BuildLine[] = [
    { label: "Gold", have: gold, need: goldNeed, met: gold >= goldNeed, source: GOLD_SOURCE },
  ];
  for (const material of materials) {
    const have = inventoryQuantity(inventory, material.item);
    lines.push({
      label: machineItemNoun(material.item, material.quantity),
      have,
      need: material.quantity,
      met: have >= material.quantity,
      source: SOURCE[material.item] ?? null,
    });
  }
  return lines;
}

export function affordable(lines: readonly BuildLine[]): boolean {
  return lines.every((line) => line.met);
}

export function buildCost(
  kind: MachineKind,
  gold: number,
  inventory: StackAcresInventory,
): BuildCost {
  const def = MACHINE_CATALOGUE[kind];
  const lines = costLines(def.placeCost, def.materials ?? [], gold, inventory);
  return { kind, name: def.label, place: PLACE[kind], lines, affordable: affordable(lines) };
}

export function buildPlace(kind: MachineKind): BuildPlace {
  return PLACE[kind];
}

export function costSummary(cost: { lines: readonly BuildLine[] }): string {
  return cost.lines.map((line) => `${line.need.toLocaleString()} ${line.label}`).join(" + ");
}

export function shortLines(cost: { lines: readonly BuildLine[] }): BuildLine[] {
  return cost.lines
    .filter((line) => !line.met)
    .sort((a, b) => a.have / a.need - b.have / b.need);
}

export function buildShortfall(cost: { lines: readonly BuildLine[] }): string | null {
  const short = shortLines(cost);
  if (short.length === 0) return null;
  const parts = short.map((line) => `${(line.need - line.have).toLocaleString()} more ${line.label}`);
  const needed =
    parts.length === 1 ? parts[0] : `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}`;
  const sources = [...new Set(short.flatMap((line) => (line.source ? [line.source] : [])))];
  return [`You need ${needed}.`, ...sources.map((source) => `${source}.`)].join(" ");
}
