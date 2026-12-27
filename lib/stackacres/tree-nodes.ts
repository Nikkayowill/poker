import homesteadArea from "@/public/stackacres-td/areas/homestead/area.json";
import { FAR_FIELD_TIMBER } from "./far-field-timber";

type TreeProp = { x: number; y: number; frame: string; h: number; sway?: unknown; tag?: string };

const treeProps = (homesteadArea.props as TreeProp[]).filter((prop) => prop.sway !== undefined && prop.h >= 30);

function propKey(prop: Pick<TreeProp, "x" | "y" | "frame">): string {
  return `${prop.x}:${prop.y}:${prop.frame}`;
}

// Ids are saved per player, so they come from where the tree stands, not its place in area.json. Adding or
// reordering props must not rename anyone's trees.
function idForProp(prop: TreeProp): string {
  if (prop.tag?.startsWith("tree:")) return prop.tag.slice("tree:".length);
  return `homestead-tree-${prop.x}-${prop.y}`;
}

const TREE_ID_BY_KEY = new Map(treeProps.map((prop) => [propKey(prop), idForProp(prop)]));

export const WOOD_NODE_IDS: readonly string[] = [...TREE_ID_BY_KEY.values(), ...FAR_FIELD_TIMBER.map(t => t.id)];

export type WoodNodeId = string;

export type TreeThickness = "thin" | "medium" | "thick";

export function thicknessForHeight(h: number): TreeThickness {
  if (h < 72) return "thin";
  if (h < 90) return "medium";
  return "thick";
}

const THICKNESS_BY_ID = new Map<string, TreeThickness>(
  treeProps.map((prop): [string, TreeThickness] => [idForProp(prop), thicknessForHeight(prop.h)]),
);

export function treeThickness(id: string): TreeThickness {
  return THICKNESS_BY_ID.get(id) ?? "medium";
}

export function treeNodeIdForProp(prop: Pick<TreeProp, "x" | "y" | "frame">): string | null {
  return TREE_ID_BY_KEY.get(propKey(prop)) ?? null;
}

const WOOD_NODE_ID_SET = new Set<string>(WOOD_NODE_IDS);

export function isWoodNodeId(value: string): value is WoodNodeId {
  return WOOD_NODE_ID_SET.has(value);
}
