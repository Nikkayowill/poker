/**
 * Trees and yard pieces a player sets out on the Homestead for looks. They are placed, moved and stored with the
 * buildings (empire-buildings.ts). Art: art/stackacres-td/limezu/yard_decor.py.
 */

export const YARD_DECOR_GROUPS = [
  { id: "trees", label: "Trees" },
  { id: "yard", label: "Farm yard" },
  { id: "comforts", label: "Comforts" },
] as const;
export type YardDecorGroup = (typeof YARD_DECOR_GROUPS)[number]["id"];

/** Pieces standing at once, on one farm. */
export const YARD_DECOR_CAP = 240;

export interface YardDecorDef {
  readonly label: string;
  readonly group: YardDecorGroup;
  /** Squares it stands on. A tree is only its trunk; the crown hangs over the squares around it. */
  readonly w: number;
  readonly h: number;
  /** Lies on the ground, so it is walked over. */
  readonly flat?: true;
  /** Drawings in its loop. */
  readonly frames?: number;
  /** Where it glows after dark, in pixels above its foot. */
  readonly light?: { readonly kind: "lamp" | "lantern"; readonly up: number };
  /** A crown drawn without its own shade gets some this wide. */
  readonly shade?: number;
}

const piece = (label: string, group: YardDecorGroup, w: number, h: number, more: Partial<YardDecorDef> = {}): YardDecorDef => ({ label, group, w, h, ...more });

const DEFS = {
  "apple-tree": piece("Apple tree", "trees", 1, 1, { shade: 48 }),
  "lemon-tree": piece("Lemon tree", "trees", 1, 1, { shade: 40 }),
  "peach-tree": piece("Peach tree", "trees", 1, 1, { shade: 46 }),
  "orange-tree": piece("Orange tree", "trees", 1, 1, { shade: 50 }),
  "banana-tree": piece("Banana tree", "trees", 1, 1, { shade: 44 }),
  "shade-tree": piece("Shade tree", "trees", 1, 1, { shade: 32 }),
  cypress: piece("Cypress", "trees", 1, 1, { shade: 26 }),
  "swing-tree": piece("Tire swing tree", "trees", 2, 1),
  "potted-apple": piece("Potted apple tree", "trees", 1, 1),
  "potted-orange": piece("Potted orange tree", "trees", 1, 1),
  "round-bush": piece("Round bush", "trees", 2, 1),
  topiary: piece("Potted topiary", "trees", 1, 1),
  "flower-box": piece("Flower box", "trees", 2, 1),
  "sunflower-pot": piece("Potted sunflower", "trees", 1, 1),
  "flower-bucket": piece("Bucket of flowers", "trees", 1, 1),
  "hedge-bear": piece("Hedge bear", "trees", 1, 1),
  "hedge-elephant": piece("Hedge elephant", "trees", 3, 1),
  "hay-bale": piece("Hay bale", "yard", 2, 1),
  "hay-pile": piece("Hay pile", "yard", 2, 1),
  "log-pile": piece("Log pile", "yard", 2, 1),
  "feed-sacks": piece("Feed sacks", "yard", 2, 1),
  bucket: piece("Wooden bucket", "yard", 1, 1),
  crate: piece("Crate", "yard", 1, 1),
  "milk-can": piece("Milk can", "yard", 1, 1),
  "clay-pot": piece("Clay pot", "yard", 1, 1),
  "stone-well": piece("Stone well", "yard", 2, 1),
  "water-trough": piece("Water trough", "yard", 2, 1),
  "hay-trough": piece("Hay trough", "yard", 2, 1),
  "wood-sign": piece("Wooden sign", "yard", 1, 1),
  "cow-sign": piece("Cow sign", "yard", 1, 1),
  "chalk-sign": piece("Chalk sign", "yard", 1, 1),
  "cheese-rack": piece("Cheese rack", "yard", 2, 1),
  "garden-cart": piece("Garden cart", "yard", 2, 1),
  "watering-can": piece("Old watering can", "yard", 1, 1),
  birdhouse: piece("Birdhouse", "yard", 1, 1),
  "garden-shed": piece("Garden shed", "yard", 3, 2),
  "park-bench": piece("Park bench", "comforts", 3, 1),
  "lamp-post": piece("Lamp post", "comforts", 1, 1, { light: { kind: "lamp", up: 48 } }),
  "camp-lantern": piece("Camp lantern", "comforts", 1, 1, { light: { kind: "lantern", up: 8 } }),
  campfire: piece("Campfire", "comforts", 1, 1, { frames: 6, light: { kind: "lantern", up: 8 } }),
  "cooking-fire": piece("Cooking fire", "comforts", 2, 1, { frames: 6, light: { kind: "lantern", up: 8 } }),
  "picnic-table": piece("Picnic table", "comforts", 2, 2),
  "picnic-blanket": piece("Picnic blanket", "comforts", 3, 2, { flat: true }),
  "camp-chair": piece("Camp chair", "comforts", 1, 1),
  tent: piece("Tent", "comforts", 4, 2),
  signpost: piece("Signpost", "comforts", 1, 1),
  "notice-board": piece("Notice board", "comforts", 2, 1),
  "washing-line": piece("Washing line", "comforts", 4, 1, { frames: 6 }),
  "swing-set": piece("Swing set", "comforts", 4, 1),
  sandbox: piece("Sandbox", "comforts", 4, 2),
  "stone-basin": piece("Stone basin", "comforts", 2, 1, { frames: 6 }),
  fountain: piece("Fountain", "comforts", 4, 4, { frames: 6 }),
  "water-maiden": piece("Water maiden", "comforts", 3, 2, { frames: 6 }),
  "angel-statue": piece("Angel statue", "comforts", 3, 2),
  "small-statue": piece("Small statue", "comforts", 1, 1),
  "stone-column": piece("Stone column", "comforts", 1, 1),
} satisfies Record<string, YardDecorDef>;

export type YardDecorKind = keyof typeof DEFS;
export const YARD_DECOR: Readonly<Record<YardDecorKind, YardDecorDef>> = DEFS;
export const YARD_DECOR_KINDS = Object.keys(DEFS) as YardDecorKind[];

export function isYardDecor(kind: string): kind is YardDecorKind {
  return Object.hasOwn(DEFS, kind);
}

/** The drawings of a piece in common/yard-decor.json, in the order they play. */
export function yardDecorFrames(kind: YardDecorKind): string[] {
  return Array.from({ length: YARD_DECOR[kind].frames ?? 1 }, (_, step) => (step === 0 ? kind : `${kind}_${step}`));
}
