/**
 * Bake the farmer in the LPC frame order. game-sheet.ts places the result in the live atlas.
 *
 * It is build.py's own recipe. For every source frame build.py shrinks (a "slot", listed in
 * bake.json) the look's LPC layers are recoloured and stacked at full size, bent at the hips for the
 * harvest, shrunk with lpc.shrink's exact filter and stood on row 44. The frames are then put in
 * sheet order, the eight-frame walk gets its undip, redrawn legs and hop, and the whole sheet is cut
 * to 48 colours with Pillow's median cut. Shrinking each layer on its own and stacking the results
 * looks visibly different, so there is no shortcut there.
 *
 * Pure: no DOM, no Node. `loadLayer` fetches an atlas; decode it with `decodePng` (bake-png.ts),
 * never through a canvas.
 */

import { alphaBox, blankImage, compositeOver, drawnAt, recolour, rgbKey, type RgbaImage } from "./bake-pixels";
import { colourAllowed } from "./look";
import { overheadSwing } from "./overhead-swing";
import { quantizeMedianCut } from "./quantize";
import { shrinkLpc } from "./shrink";
import { isHexColour, tintRamp, type Rgb, type TintProfile } from "./tint";
import { OPTIONAL_SLOTS, type FarmerLook, type WardrobeBody, type WardrobeCatalogue, type WardrobeSlot } from "./types";

export type { RgbaImage } from "./bake-pixels";
export { decodePng } from "./bake-png";

// --- bake.json -------------------------------------------------------------------------------------

/** One source frame build.py shrinks: its canvas size, the harvest bend, the shrink, the paste. */
export interface BakeSlot {
  readonly size: number;
  /** [drop, dx]: the body above the waist lowered and pushed sideways, or null. */
  readonly bent: readonly [number, number] | null;
  readonly shrink: readonly [number, number];
  readonly at: readonly [number, number];
}

/** A run of sheet frames: one tag in one direction. */
export interface BakeBlock {
  readonly tag: string;
  readonly dir: string;
  readonly frames: readonly number[];
  readonly durations: readonly number[];
  /** The eight-frame walk: undipped, legs posed from `stand` when it is set, then hopped. */
  readonly stride?: boolean;
  readonly stand?: number | null;
}

export interface BakeRecolour {
  readonly material: string;
  /** The ramp the art is drawn in. */
  readonly from: string;
  /** Which of the look's colours it becomes. */
  readonly to: "skin" | "eyes" | "hair" | "item";
}

export interface BakeLayerRef {
  readonly z: number;
  readonly atlas?: string;
  /** LPC items that ship a file per colour: the atlas for each colour id. */
  readonly byColour?: Readonly<Record<string, string>>;
  readonly recolour?: readonly BakeRecolour[];
}

export interface BakeLayout {
  readonly size: readonly [number, number];
  /** [x, y, w, h] in the atlas. */
  readonly crops: readonly (readonly [number, number, number, number])[];
  /** Per slot: [crop, x, y] on the slot's canvas, or null when the layer draws nothing there. */
  readonly slots: readonly (readonly [number, number, number] | null)[];
}

export interface BakeData {
  readonly version: number;
  readonly frame: number;
  readonly columns: number;
  readonly colours: number;
  readonly key: readonly [number, number, number];
  readonly waist: number;
  readonly feet: readonly [number, number];
  readonly hop: readonly number[];
  readonly lift: readonly [readonly number[], readonly number[]];
  readonly stack: readonly WardrobeSlot[];
  readonly ramps: Readonly<Record<string, Readonly<Record<string, readonly (readonly [number, number, number])[]>>>>;
  /** Per palette material, how a free colour's ramp is shaped (see tint.ts). */
  readonly tints: Readonly<Record<string, TintProfile>>;
  readonly colourRamps: Readonly<Record<string, { readonly material: string; readonly ramp: string }>>;
  readonly slots: readonly BakeSlot[];
  readonly program: readonly BakeBlock[];
  readonly bodies: Readonly<Record<WardrobeBody, { readonly fixed: readonly BakeLayerRef[]; readonly tools: readonly BakeLayerRef[] }>>;
  readonly items: Readonly<
    Record<string, { readonly bodies: Readonly<Partial<Record<WardrobeBody, readonly BakeLayerRef[]>>>; readonly recolour: readonly BakeRecolour[] }>
  >;
  readonly atlases: Readonly<Record<string, { readonly file: string; readonly layout: string }>>;
  readonly layouts: Readonly<Record<string, BakeLayout>>;
}

/** Fetch one atlas by its path under public/stackacres-td/wardrobe/, decoded (see decodePng). */
export type LayerLoader = (path: string) => Promise<RgbaImage>;

// --- the look as layers ----------------------------------------------------------------------------

interface Layer {
  readonly z: number;
  readonly file: string;
  readonly layout: BakeLayout;
  readonly table: ReadonlyMap<number, number>;
}

function fail(message: string): never {
  throw new Error(`wardrobe bake: ${message}`);
}

/** The ramp a pick is recoloured to: a catalogue colour's own, or one made for a picked "#rrggbb". */
function rampFor(bake: BakeData, colourId: string | null, material: string): readonly Rgb[] {
  if (!colourId) fail(`no colour for ${material}`);
  if (isHexColour(colourId)) return tintRamp(bake.tints[material] ?? fail(`no tint profile for ${material}`), colourId);
  const entry = bake.colourRamps[colourId] ?? fail(`unknown colour ${colourId}`);
  if (entry.material !== material) fail(`${colourId} is not a ${material} colour`);
  return bake.ramps[material]?.[entry.ramp] ?? fail(`no ${material} ramp ${entry.ramp}`);
}

/** lpc.Character._mapping: the look's skin, eyes and hair first, then the item's own colour. */
function tableFor(bake: BakeData, look: FarmerLook, recolours: readonly BakeRecolour[], itemColour: string | null): Map<number, number> {
  const table = new Map<number, number>();
  for (const r of recolours) {
    const pick =
      r.to === "skin" ? look.picks.skin.colour : r.to === "eyes" ? look.picks.eyes.colour : r.to === "hair" ? look.picks.hair.colour : itemColour;
    const dst = rampFor(bake, pick, r.material);
    const ramps = bake.ramps[r.material] ?? fail(`no ${r.material} ramps`);
    const src = ramps[r.from] ?? fail(`no ${r.material} ramp ${r.from}`);
    src.forEach((c, i) => {
      const d = dst[i];
      if (c[0] !== d[0] || c[1] !== d[1] || c[2] !== d[2]) table.set(rgbKey(c[0], c[1], c[2]), rgbKey(d[0], d[1], d[2]));
      else table.delete(rgbKey(c[0], c[1], c[2]));
    });
  }
  return table;
}

function atlasOf(bake: BakeData, key: string): { file: string; layout: BakeLayout } {
  const atlas = bake.atlases[key] ?? fail(`no atlas ${key}`);
  return { file: atlas.file, layout: bake.layouts[atlas.layout] ?? fail(`no layout ${atlas.layout}`) };
}

/**
 * The look's layers in drawing order. Throws on anything the catalogue does not offer: an unknown
 * item or colour, an item in the wrong slot or on a body it is not drawn for.
 */
function layersFor(look: FarmerLook, catalogue: WardrobeCatalogue, bake: BakeData): Layer[] {
  const body = bake.bodies[look.body] ?? fail(`unknown body ${String(look.body)}`);
  for (const slot of ["skin", "eyes", "hair"] as const) {
    const pick = look.picks[slot];
    const item = catalogue.items.find((i) => i.id === pick.item) ?? fail(`unknown ${slot} ${String(pick.item)}`);
    if (item.slot !== slot || !item.bodies.includes(look.body)) fail(`${item.id} is not a ${slot} for ${look.body}`);
    if (!colourAllowed(item, pick.colour)) fail(`${item.id} does not come in ${String(pick.colour)}`);
  }
  const stacked: { z: number; order: number; layer: Layer }[] = [];
  const push = (ref: BakeLayerRef, atlasKey: string, recolours: readonly BakeRecolour[], itemColour: string | null) => {
    const { file, layout } = atlasOf(bake, atlasKey);
    stacked.push({ z: ref.z, order: stacked.length, layer: { z: ref.z, file, layout, table: tableFor(bake, look, recolours, itemColour) } });
  };
  for (const ref of body.fixed) push(ref, ref.atlas ?? fail("body layer without atlas"), ref.recolour ?? [], null);
  for (const slot of bake.stack) {
    const pick = look.picks[slot];
    if (!pick || pick.item === null) {
      if (OPTIONAL_SLOTS.includes(slot)) continue;
      fail(`${slot} cannot be empty`);
    }
    const item = catalogue.items.find((i) => i.id === pick.item) ?? fail(`unknown item ${pick.item}`);
    if (item.slot !== slot) fail(`${item.id} is not a ${slot}`);
    if (!item.bodies.includes(look.body)) fail(`${item.id} is not drawn for ${look.body}`);
    if (item.colours.length ? !colourAllowed(item, pick.colour) : pick.colour !== null) {
      fail(`${item.id} does not come in ${String(pick.colour)}`);
    }
    const entry = bake.items[item.id] ?? fail(`no bake data for ${item.id}`);
    const refs = entry.bodies[look.body] ?? fail(`no ${look.body} layers for ${item.id}`);
    for (const ref of refs) {
      const key = ref.atlas ?? (pick.colour ? ref.byColour?.[pick.colour] : undefined) ?? fail(`no ${item.id} atlas in ${String(pick.colour)}`);
      push(ref, key, entry.recolour, item.slot === "hair" ? null : pick.colour);
    }
  }
  for (const ref of body.tools) push(ref, ref.atlas ?? fail("tool layer without atlas"), [], null);
  // zPos order; equal zPos keeps the stacking order (Python's sort is stable).
  stacked.sort((a, b) => a.z - b.z || a.order - b.order);
  return stacked.map((s) => s.layer);
}

/** Every atlas file a look needs, e.g. to prefetch them. Throws like the bake on a bad look. */
export function layerFilesFor(look: FarmerLook, catalogue: WardrobeCatalogue, bake: BakeData): string[] {
  return [...new Set(layersFor(look, catalogue, bake).map((l) => l.file))];
}

// --- frames ------------------------------------------------------------------------------------------

type Loaded = { readonly layer: Layer; readonly image: RgbaImage };

async function load(layers: Layer[], loadLayer: LayerLoader): Promise<Loaded[]> {
  const cache = new Map<string, Promise<RgbaImage>>();
  return Promise.all(
    layers.map(async (layer) => {
      let raw = cache.get(layer.file);
      if (!raw) {
        raw = loadLayer(layer.file);
        cache.set(layer.file, raw);
      }
      const image = await raw;
      const [w, h] = layer.layout.size;
      if (image.width !== w || image.height !== h) fail(`${layer.file} is ${image.width}x${image.height}, expected ${w}x${h}`);
      return { layer, image: recolour(image, layer.table) };
    }),
  );
}

/** build.bent: the body above the waist lowered by `drop` and pushed `dx` sideways. */
function bent(frame: RgbaImage, drop: number, dx: number, waist: number): RgbaImage {
  const out = blankImage(frame.width, frame.height);
  compositeOver(out, frame, 0, waist, frame.width, frame.height - waist, 0, waist);
  compositeOver(out, frame, 0, 0, frame.width, waist, dx, drop);
  return out;
}

/** Composite at original LPC resolution so the mirror can also show facial details. */
function sourcePose(bake: BakeData, loaded: readonly Loaded[], s: number): RgbaImage {
  const slot = bake.slots[s];
  let canvas = blankImage(slot.size, slot.size);
  for (const { layer, image } of loaded) {
    const ref = layer.layout.slots[s];
    if (!ref) continue;
    const [x, y, w, h] = layer.layout.crops[ref[0]];
    compositeOver(canvas, image, x, y, w, h, ref[1], ref[2]);
  }
  if (slot.bent) canvas = bent(canvas, slot.bent[0], slot.bent[1], bake.waist);
  return canvas;
}

function placePose(bake: BakeData, s: number, canvas: RgbaImage): RgbaImage {
  const slot = bake.slots[s];
  const small = shrinkLpc(canvas, slot.shrink[0], slot.shrink[1]);
  return drawnAt(small, bake.frame, bake.frame, slot.at[0], slot.at[1]);
}

/** build.hip: the row the legs part at. */
function hip(stand: RgbaImage, feet: readonly [number, number]): number {
  const [fx, fy] = feet;
  let row = fy;
  const a = (x: number, y: number) => stand.data[(y * stand.width + x) * 4 + 3];
  while (row > 0 && a(fx - 1, row - 1) === 0 && a(fx, row - 1) === 0) row--;
  return row;
}

/** build.stepped: eight walk frames with the legs posed from the standing frame. */
function stepped(bake: BakeData, walk: RgbaImage[], stand: RgbaImage): RgbaImage[] {
  const size = bake.frame;
  const fx = bake.feet[0];
  const HIP = hip(stand, bake.feet);
  const legs: RgbaImage = { width: size, height: size, data: new Uint8ClampedArray(stand.data) };
  for (const y of [HIP - 2, HIP - 1]) {
    for (let x = 0; x < size; x++) {
      if (stand.data[(HIP * size + x) * 4 + 3] === 0) legs.data.fill(0, (y * size + x) * 4, (y * size + x) * 4 + 4);
    }
  }
  legs.data.fill(0, 0, Math.max(0, HIP - 2) * size * 4);
  return walk.map((frame, i) => {
    const got = blankImage(size, size);
    const sides: [number, number, number][] = [
      [0, fx, bake.lift[0][i]],
      [fx, size, bake.lift[1][i]],
    ];
    for (const [x0, x1, lift] of sides) compositeOver(got, legs, x0, HIP - 2, x1 - x0, size - (HIP - 2), x0, HIP - 2 - lift);
    compositeOver(got, frame, 0, 0, size, HIP, 0, 0);
    return got;
  });
}

function shifted(img: RgbaImage, dy: number): RgbaImage {
  return drawnAt(img, img.width, img.height, 0, dy);
}

/** build.undipped: every frame's top where the first frame's is. */
function undipped(walk: RgbaImage[]): RgbaImage[] {
  const top = (alphaBox(walk[0]) ?? fail("empty walk frame"))[1];
  return walk.map((f) => shifted(f, top - (alphaBox(f) ?? fail("empty walk frame"))[1]));
}

/** The sheet's frames, in farmer.json order. */
function programFrames(bake: BakeData, slotAt: (s: number) => RgbaImage): Map<number, RgbaImage> {
  const out = new Map<number, RgbaImage>();
  let index = 0;
  for (const block of bake.program) {
    const first = index;
    index += block.frames.length;
    let frames = block.frames.map((s) => slotAt(s));
    if (block.stride) {
      frames = undipped(frames);
      if (block.stand !== null && block.stand !== undefined) frames = stepped(bake, frames, slotAt(block.stand));
      frames = frames.map((f, i) => shifted(f, bake.hop[i]));
    }
    frames.forEach((f, i) => {
      out.set(first + i, f);
    });
  }
  return out;
}

function frameCount(bake: BakeData): number {
  return bake.program.reduce((n, b) => n + b.frames.length, 0);
}

// --- the palette ---------------------------------------------------------------------------------------

/** build.paletted, then read back as the PNG decodes: 48 colours, the one nearest magenta clear. */
function paletted(bake: BakeData, sheet: RgbaImage): RgbaImage {
  const n = sheet.width * sheet.height;
  const rgb = new Uint8Array(n * 3);
  const [kr, kg, kb] = bake.key;
  for (let i = 0; i < n; i++) {
    const s = i * 4;
    if (sheet.data[s + 3] >= 128) {
      rgb[i * 3] = sheet.data[s];
      rgb[i * 3 + 1] = sheet.data[s + 1];
      rgb[i * 3 + 2] = sheet.data[s + 2];
    } else {
      rgb[i * 3] = kr;
      rgb[i * 3 + 1] = kg;
      rgb[i * 3 + 2] = kb;
    }
  }
  const { palette, indices } = quantizeMedianCut(rgb, bake.colours);
  const entries = palette.length / 3;
  if (entries < bake.colours) fail(`only ${entries} colours`);
  let clear = 0;
  let clearDist = Infinity;
  for (let i = 0; i < bake.colours; i++) {
    const d = (palette[i * 3] - kr) ** 2 + (palette[i * 3 + 1] - kg) ** 2 + (palette[i * 3 + 2] - kb) ** 2;
    if (d < clearDist) {
      clearDist = d;
      clear = i;
    }
  }
  const data = new Uint8ClampedArray(n * 4);
  for (let i = 0; i < n; i++) {
    const p = indices[i];
    data[i * 4] = palette[p * 3];
    data[i * 4 + 1] = palette[p * 3 + 1];
    data[i * 4 + 2] = palette[p * 3 + 2];
    data[i * 4 + 3] = p === clear ? 0 : 255;
  }
  return { width: sheet.width, height: sheet.height, data };
}

// --- the API -------------------------------------------------------------------------------------------

/**
 * The whole sheet for a look: 48px frames, four to a row, in the frame order of
 * public/stackacres-td/characters/farmer.json, which stays the atlas for every look. Transparent
 * pixels are alpha 0 (their colour is the palette's clear entry, as the shipped PNG decodes).
 */
export async function bakeFarmerSheet(
  look: FarmerLook,
  catalogue: WardrobeCatalogue,
  bake: BakeData,
  loadLayer: LayerLoader,
): Promise<RgbaImage> {
  const loaded = await load(layersFor(look, catalogue, bake), loadLayer);
  const cache = new Map<number, RgbaImage>();
  const slotAt = (s: number) => {
    let f = cache.get(s);
    if (!f) {
      f = placePose(bake, s, sourcePose(bake, loaded, s));
      cache.set(s, f);
    }
    return f;
  };
  const frames = programFrames(bake, slotAt);
  const count = frameCount(bake);
  const size = bake.frame;
  const sheet = blankImage(bake.columns * size, Math.ceil(count / bake.columns) * size);
  for (const [i, f] of frames) compositeOver(sheet, f, 0, 0, size, size, (i % bake.columns) * size, Math.floor(i / bake.columns) * size);
  // Replacing the slash cells after palette reduction preserves every
  // other pose's colours and gives the tool edges their own steel ramp.
  const result = paletted(bake, sheet);
  const skin = rampFor(bake, look.picks.skin.colour, "body");
  const cloth = rampFor(bake, look.picks.top.colour, "cloth");
  let index = 0;
  for (const block of bake.program) {
    if (block.tag === "axe" || block.tag === "pick" || block.tag === "hoe") {
      // The third net pose is the open-armed spellcast. The fourth has
      // the wide stance of a lunge in profile.
      const pose = bake.program.find(p => p.tag === "net" && p.dir === block.dir) ?? fail("missing open arm pose");
      const body = slotAt(pose.frames[2]);
      const stance = block.dir === "left" || block.dir === "right" ? slotAt(pose.frames[3]) : body;
      const swing = overheadSwing(block.tag, block.dir, body, stance, skin, cloth, look.picks.top.item ?? "");
      if (swing.length !== block.frames.length) fail("swing frame count");
      for (const [i, frame] of swing.entries()) {
        const x = ((index + i) % bake.columns) * size;
        const y = Math.floor((index + i) / bake.columns) * size;
        for (let row = 0; row < size; row++) {
          result.data.set(frame.data.subarray(row * size * 4, (row + 1) * size * 4), ((y + row) * result.width + x) * 4);
        }
      }
    }
    index += block.frames.length;
  }
  return result;
}

/** Preview just the four standing poses. Only the final game sheet gets palette reduction. */
export async function bakePreview(
  look: FarmerLook,
  catalogue: WardrobeCatalogue,
  bake: BakeData,
  loadLayer: LayerLoader,
) {
  const loaded = await load(layersFor(look, catalogue, bake), loadLayer);
  return ["down", "left", "up", "right"].map(dir => {
    const slot = bake.program.find(block => block.tag === "walk" && block.dir === dir)?.frames[1] ?? fail(`missing ${dir} pose`);
    const source = sourcePose(bake, loaded, slot);
    const top = (alphaBox(source) ?? fail("empty standing pose"))[1];
    const portrait = drawnAt(source, 32, 32, 16 - source.width / 2, -top);
    return { portrait, figure: placePose(bake, slot, source) };
  });
}

/** Render just the rod layers to locate the tip independently of clothing colours. */
export async function bakeRodFrames(
  look: FarmerLook, catalogue: WardrobeCatalogue, bake: BakeData, loadLayer: LayerLoader,
): Promise<RgbaImage> {
  const layers = layersFor(look, catalogue, bake).filter(layer => layer.file.includes("fishing_rod"));
  const loaded = await load(layers, loadLayer);
  const size = bake.frame;
  const sheet = blankImage(bake.columns * size, Math.ceil(frameCount(bake) / bake.columns) * size);
  let index = 0;
  for (const block of bake.program) {
    for (const slot of block.frames) {
      if (block.tag === "fish") {
        const frame = placePose(bake, slot, sourcePose(bake, loaded, slot));
        compositeOver(sheet, frame, 0, 0, size, size, index % bake.columns * size, Math.floor(index / bake.columns) * size);
      }
      index++;
    }
  }
  return sheet;
}
