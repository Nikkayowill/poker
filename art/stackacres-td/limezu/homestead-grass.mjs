// Bake the four Mana Seed Gentle Forest v01 grass tiles into the Homestead.
// Run on the finished LimeZu export, before generating the overview map.
import { readFileSync, writeFileSync } from "node:fs";
import sharp from "sharp";

const dir = "public/stackacres-td/areas/homestead";
const [source, original = dir] = process.argv.slice(2);
if (!source) throw Error("Pass the local path to gentle forest v01.png");
const { frames } = JSON.parse(readFileSync(dir + "/props.json", "utf8"));
const { tile, width, height, props: scenery } = JSON.parse(readFileSync(dir + "/area.json", "utf8"));
const load = path => sharp(path).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
const ground = await load(original + "/ground-0.png");
const props = await load(original + "/props.png");
const grass = await sharp(source).extract({ left: 16, top: 80, width: 32, height: 32 })
  .removeAlpha().raw().toBuffer();
if (tile !== 16 || ground.info.width !== width * 32 || ground.info.height !== height * 32) {
  throw Error("Expected 16px Homestead tiles at double resolution");
}

// Keep the preview's grass pattern. Lift the cool greens a little under
// the LimeZu trees, retaining the broad patches of light in the farmyard.
const greens = new Map([[0x4a6331, 0x497336], [0x6b8439, 0x68913d], [0x84ad21, 0x84b62e]]);
const pattern = [];
for (let i = 0; i < grass.length; i += 3) {
  const colour = greens.get(grass.readUIntBE(i, 3));
  if (!colour) throw Error("Expected the v01 grass palette");
  pattern.push(colour);
}
const lawn = new Map([
  [0x479757, 0], [0x509950, 3], [0x4e9d55, 5], [0x539f54, 8], [0x459053, -4],
  // The farmhouse casts its own shadow on the ground sheet.
  [0x47764a, -14], [0x44754b, -16], [0x3e6c4a, -22], [0x3f714c, -19], [0x457248, -17],
  [0x53a65d, 8], [0x63ad58, 5], [0x39884e, -3], [0x79a15c, 6], [0x75b95e, 6],
]);
// Reuse the same leaf colours on painted tufts, loose weeds and low shrubs.
// Only remap greens. Preserve outlines, flower heads and all alpha values.
const blades = new Map([
  [0x2a744c, 0x345832], [0x37854e, 0x537e35], [0x268b49, 0x416f32],
  [0x2d7256, 0x345d39], [0x479757, 0x79a938], [0x46a44d, 0x78ab3e],
]);
const bushes = new Map([
  [0x1a5249, 0x1d493c], [0x1f614f, 0x265e42], [0x17704b, 0x307040],
  [0x268b49, 0x3b873e], [0x21983d, 0x4b9936], [0x2da233, 0x65a934],
  [0x49a92f, 0x86bc39], [0x64b63b, 0xa6d04b],
]);
const weeds = new Map([
  [0x396539, 0x314e30], [0x4f803e, 0x3f6534], [0x548544, 0x4d7737],
  [0x78a14a, 0x88b53f], [0x7da94c, 0x96c24b], [0x9cba58, 0xa9d055], [0xa5c05d, 0xb6d763],
]);

// A fixed shuffle avoids repeating the same diagonal line every four tiles.
let seed = 587;
const patches = Uint8Array.from({ length: width * height }, () => {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  return seed >>> 30;
});
let touched = 0;
for (let y = 0; y < height * tile; y++) {
  for (let x = 0; x < width * tile; x++) {
    const i = (y * ground.info.width + x) * 8;
    const base = ground.data.readUIntBE(i, 3);
    const light = lawn.get(base);
    let colour = blades.get(base) ?? bushes.get(base);
    if (light !== undefined) {
      const variant = patches[(y >> 4) * width + (x >> 4)];
      const u = (variant & 1) * tile + x % tile;
      const v = (variant >> 1) * tile + y % tile;
      colour = pattern[v * 32 + u] + light * 0x010101;
      touched++;
    }
    if (colour === undefined) continue;
    for (const offset of [0, 4, ground.info.width * 4, ground.info.width * 4 + 4]) {
      ground.data.writeUIntBE(colour, i + offset, 3);
    }
  }
}
if (touched < width * height) throw Error("Run on the original Homestead ground before applying grass");

const forage = new Set(scenery
  .filter(prop => prop.tag?.startsWith("forage:")).map(prop => prop.frame));
function* visiblePixels(frame) {
  for (let y = frame.y; y < frame.y + frame.h; y++) {
    for (let x = frame.x; x < frame.x + frame.w; x++) {
      const i = (y * props.info.width + x) * 4;
      if (props.data[i + 3]) yield i;
    }
  }
}

for (const [name, { frame }] of Object.entries(frames)) {
  let palette;
  if (name === "land-grass" || name === "land-wildflowers") {
    palette = weeds;
  } else if (name.startsWith("land-scrub-") || forage.has(name)) {
    palette = bushes;
  } else {
    // Only plain green tufts. Other small frames include mushrooms and rocks.
    if (frame.w !== tile || frame.h !== tile) continue;
    if (![...visiblePixels(frame)].every(i => blades.has(props.data.readUIntBE(i, 3)))) continue;
    palette = blades;
  }
  for (const i of visiblePixels(frame)) {
    const colour = palette.get(props.data.readUIntBE(i, 3));
    if (colour !== undefined) props.data.writeUIntBE(colour, i, 3);
  }
}
for (const [name, { data, info }] of [["ground-0", ground], ["props", props]]) {
  writeFileSync(dir + "/" + name + ".png", await sharp(data, { raw: info }).png({ compressionLevel: 9 }).toBuffer());
}
