/**
 * The pictures StackAcres draws into a DOM icon: a ripe crop for the seed strip and the shop, the five animals for
 * the herd icons, the watering can, and the three spades on the equipment shelf.
 *
 * They are all cut from art that is already in the game, so an icon is the same picture as the thing on the map:
 * the crops and animals from the map's own atlas (public/stackacres-td/common/sprites.png), the can from the
 * Modern UI kit, the spades from Modern Farm's shovel. `art/stackacres-td/brand/items.py` and `mui.py` write them.
 *
 * A painter in stackacres-art.ts stands behind each name and draws if the file has not arrived or fails to load.
 *
 * The module is imported by Node tests through the painter module, so it must never touch `Image` at import time.
 */

export const SPRITE_ART = {
  cow: "/stackacres-td/ui/items/animal-cow.png",
  hen: "/stackacres-td/ui/items/animal-hen.png",
  sheep: "/stackacres-td/ui/items/animal-sheep.png",
  ox: "/stackacres-td/ui/items/animal-ox.png",
  hog: "/stackacres-td/ui/items/animal-hog.png",
  bell_pepper2: "/stackacres-td/ui/items/crop-bell_pepper.png",
  broccoli2: "/stackacres-td/ui/items/crop-broccoli.png",
  cabbage2: "/stackacres-td/ui/items/crop-cabbage.png",
  carrot2: "/stackacres-td/ui/items/crop-carrot.png",
  celery2: "/stackacres-td/ui/items/crop-celery.png",
  corn2: "/stackacres-td/ui/items/crop-corn.png",
  eggplant2: "/stackacres-td/ui/items/crop-eggplant.png",
  green_bean2: "/stackacres-td/ui/items/crop-green_bean.png",
  lettuce2: "/stackacres-td/ui/items/crop-lettuce.png",
  onion2: "/stackacres-td/ui/items/crop-onion.png",
  pepper2: "/stackacres-td/ui/items/crop-pepper.png",
  potato2: "/stackacres-td/ui/items/crop-potato.png",
  radish2: "/stackacres-td/ui/items/crop-radish.png",
  spinach2: "/stackacres-td/ui/items/crop-spinach.png",
  tomato2: "/stackacres-td/ui/items/crop-tomato.png",
  wheat2: "/stackacres-td/ui/items/crop-wheat.png",
  toolTrowel: "/stackacres-td/ui/items/tool-trowel.png",
  toolIronShovel: "/stackacres-td/ui/items/tool-iron-shovel.png",
  toolGoldenSpade: "/stackacres-td/ui/items/tool-golden-spade.png",
  wateringCan: "/stackacres-td/ui/mui/tool-can.png",
} as const;

export type SpriteName = keyof typeof SPRITE_ART;

/** Every name but the can, which only ever draws into a DOM icon canvas and has no painter of its own. */
export type PainterSpriteName = Exclude<SpriteName, "wateringCan">;

export const SPRITE_NAMES = Object.keys(SPRITE_ART) as readonly SpriteName[];

export function isSpriteName(name: string): name is SpriteName {
  return name in SPRITE_ART;
}

export function spriteUrl(name: SpriteName): string {
  return SPRITE_ART[name];
}

/** The Phaser texture key a raw file is loaded under, kept apart from the painter's own baked texture. */
export function spriteLoadKey(name: SpriteName): string {
  return `sprite:${name}`;
}

const loaded = new Map<SpriteName, HTMLImageElement>();
const requested = new Set<SpriteName>();
const waiting = new Set<() => void>();

/** Starts fetching one sprite, only when asked for. Safe to call any number of times; a no-op on the server. */
function loadSprite(name: SpriteName): void {
  if (requested.has(name) || typeof window === "undefined" || typeof Image === "undefined") return;
  requested.add(name);
  const img = new Image();
  img.decoding = "async";
  img.onload = () => {
    loaded.set(name, img);
    for (const cb of [...waiting]) cb();
  };
  // A sprite that fails to load is not an error worth breaking the farm
  // over: the painter it wraps is still there and still draws.
  img.onerror = () => {};
  img.src = spriteUrl(name);
}

/** The decoded image, or null while it is still coming. Asking is what starts
 *  it coming. */
export function spriteImage(name: SpriteName): HTMLImageElement | null {
  loadSprite(name);
  const img = loaded.get(name);
  return img && img.complete && img.naturalWidth > 0 ? img : null;
}

/**
 * Calls back every time another sprite arrives, so a canvas that already
 * painted the fallback can paint again. Returns its own unsubscribe.
 */
export function onSpriteReady(cb: () => void): () => void {
  waiting.add(cb);
  return () => waiting.delete(cb);
}

