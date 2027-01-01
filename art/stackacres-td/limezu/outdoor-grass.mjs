// Bake Gentle Forest v01 into the finished outdoor ground sheets.
import { readFileSync } from "node:fs";
import sharp from "sharp";

const [source, ...selected] = process.argv.slice(2);
if (!source) throw new Error("Pass the local path to gentle forest v01.png");

const common = new Map([
  [0x479757, 0], [0x539f54, 8], [0x4e9d55, 5], [0x509950, 3], [0x459053, -4],
  [0x53a65d, 8], [0x63ad58, 5], [0x39884e, -3], [0x79a15c, 6], [0x75b95e, 6],
  [0x37854e, -8], [0x2d7256, -14], [0x2a744c, -15], [0x268b49, -9], [0x46a44d, 7],
]);
// The city ground bakes the shadows of houses and trees onto the lawn.
const cityShadows = new Map([
  [0x347151,-12], [0x417551,-11], [0x235c4a,-28], [0x2b674b,-21],
  [0x205c3e,-22], [0x206a48,-20], [0x368c4b,-5], [0x268b49,-5],
  [0x58954c,2], [0x538261,-6], [0x5e9a6a,5], [0x427354,-14], [0x529760,0],
  [0x36684a,-20], [0x3b7a54,-10], [0x527754,-13], [0x497f55,-9], [0x647c54,-10],
  [0x38684f,-20], [0x3b7156,-14], [0x51775e,-12], [0x497c58,-10], [0x607957,-8],
]);
const colors = new Map([[0x4a6331,0x497336], [0x6b8439,0x68913d], [0x84ad21,0x84b62e]]);
const sample = await sharp(source).extract({ left: 16, top: 80, width: 32, height: 32 })
  .removeAlpha().raw().toBuffer();
const tiles = Array.from({ length: 1024 }, (_, index) => {
  const color = colors.get(sample.readUIntBE(index * 3, 3));
  if (color === undefined) throw new Error("Expected the Gentle Forest v01 palette");
  return color;
});
const areas = selected.length ? selected : ["city", "roadside", "empire", "thicket"];
for (const area of areas) {
  if (!["city", "roadside", "empire", "thicket"].includes(area)) throw new Error(`Unknown outdoor area ${area}`);
  const folder = `public/stackacres-td/areas/${area}`;
  const { width, height, tile } = JSON.parse(readFileSync(`${folder}/area.json`, "utf8"));
  const path = `${folder}/ground-0.png`;
  const input = process.env.GRASS_ORIGINALS ? `${process.env.GRASS_ORIGINALS}/${area}.png` : path;
  const { data, info } = await sharp(input).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const scale = info.width / (width * tile);
  if (tile !== 16 || ![1, 2].includes(scale) || info.height !== height * tile * scale) {
    throw new Error(`Unexpected size for ${path}`);
  }
  let touched = 0;
  let seed = 587;
  for (let ty = 0; ty < height; ty++) {
    for (let tx = 0; tx < width; tx++) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      const variant = seed >>> 30;
      const start = ((variant & 1) + (variant >> 1) * 32) * tile;
      for (let y = 0; y < tile * scale; y++) {
        for (let x = 0; x < tile * scale; x++) {
          const pixel = ((ty * tile * scale + y) * info.width + tx * tile * scale + x) * 4;
          if (!data[pixel + 3]) continue;
          const old = data.readUIntBE(pixel, 3);
          const light = common.get(old) ?? (area === "city" ? cityShadows.get(old) : undefined);
          if (light === undefined) continue;
          const color = tiles[start + Math.floor(y / scale) * 32 + Math.floor(x / scale)];
          data.writeUIntBE(color + light * 0x010101, pixel, 3);
          touched++;
        }
      }
    }
  }
  if (!touched) throw new Error(`No original lawn pixels in ${path}`);
  await sharp(data, { raw: info }).png({ compressionLevel: 9 }).toFile(path);
  console.log(`${area}: ${touched} grass pixels`);
}
