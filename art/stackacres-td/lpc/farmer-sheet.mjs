// Render the shipped fallback with the same code the wardrobe worker uses.
import { readFile, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import sharp from "sharp";

const require = createRequire(import.meta.url);
const vite = createRequire(require.resolve("vitest/package.json")).resolve("vite");
const { createServer } = await import(vite);
const server = await createServer({ configFile: false, resolve: { alias: { "@": resolve(".") } }, server: { middlewareMode: true, ws: false }, appType: "custom" });
const root = "public/stackacres-td";
const wardrobe = `${root}/wardrobe/lpc`;
try {
  const { bakeFarmerSheet, bakeRodFrames, decodePng } = await server.ssrLoadModule("/lib/stackacres/wardrobe/lpc/bake.ts");
  const { fitFarmer, rodTips, toGameSheet } = await server.ssrLoadModule("/lib/stackacres/wardrobe/lpc/game-sheet.ts");
  const { toLpcLook, LPC_CATALOGUE } = await server.ssrLoadModule("/lib/stackacres/wardrobe/lpc/convert.ts");
  const { defaultLook } = JSON.parse(await readFile(`${root}/wardrobe/catalogue.json`, "utf8"));
  const bake = JSON.parse(await readFile(`${wardrobe}/bake.json`, "utf8"));
  const look = toLpcLook(defaultLook);
  const loadLayer = async file => decodePng(await readFile(`${wardrobe}/${file}`));
  const native = await bakeFarmerSheet(look, LPC_CATALOGUE, bake, loadLayer);
  const rod = await bakeRodFrames(look, LPC_CATALOGUE, bake, loadLayer);
  await writeFile(`${wardrobe}/rod-tips.json`, JSON.stringify(rodTips(rod)) + "\n");
  fitFarmer(native, bake, defaultLook.body);
  const { data, width, height } = toGameSheet(native);
  await sharp(data, { raw: { width, height, channels: 4 } }).png({ compressionLevel: 9 }).toFile(`${root}/characters/farmer.png`);
} finally {
  await server.close();
}
