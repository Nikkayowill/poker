// Build-time Tiled layers. Run as a separate Node process so the seeded RNG
// never leaks into the game. See homestead.py for the complete export recipe.
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { writeFileSync } from "node:fs";
import sharp from "sharp";

const [packs, output] = process.argv.slice(2);
const require = createRequire(import.meta.url);
const { RandomMapGenerator } = require(process.env.RELDENS_GENERATOR || "@reldens/tile-map-generator");
let seed = 731824;
Math.random = () => {
  seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
  return seed / 4294967296;
};

const sheet = "1_Terrains_16x16.png";
const rootFolder = resolve(packs, "mfarm/16x16");
const { width, height } = await sharp(resolve(rootFolder, sheet)).metadata();
const columns = width / 16;
const gid = (x, y) => 1 + y * columns + x;
// Each tile in a stamp is a planting site. Use different grass variants
// as Tiled markers so the intermediate map is readable with the pack alone.
const markers = { ".": 0, T: gid(8, 8), s: gid(10, 8), r: gid(8, 12), f: gid(10, 12) };
const layerElements = {}, elementsQuantity = {};
function stamp(type, quantity, rows) {
  elementsQuantity[type] = quantity;
  layerElements[type] = [{
    type: "tilelayer", name: type, visible: true, opacity: 1,
    width: rows[0].length, height: rows.length, x: 0, y: 0,
    data: [...rows.join("")].map(symbol => markers[symbol]),
  }];
}
stamp("ridge", 48, ["..T...T.", "s...f...", "......s.", "T..T...T", ".r...T..", "..T.s..."]);
stamp("copse", 67, ["T...s", "..T..", "f...T", ".T..."]);
stamp("outcrop", 30, [".r..", "...T", "s.f."]);
stamp("pair", 90, ["..T", "T.."]);
stamp("sapling", 170, ["T"]);
stamp("understory", 165, ["s"]);
stamp("flowers", 100, ["f"]);
const generator = new RandomMapGenerator({
  rootFolder, generatedFolder: output, mapName: "woodland",
  mapSize: { mapWidth: 112, mapHeight: 84 },
  tileSheetName: sheet, tileSheetPath: sheet, tileSize: 16,
  imageWidth: width, imageHeight: height, columns, tileCount: columns * height / 16,
  groundTile: gid(3, 2), randomGroundTiles: [markers.T, markers.s, markers.r, markers.f],
  variableTilesPercentage: 13, mainPathSize: 0, blockMapBorder: false,
  layerElements, elementsQuantity, placeRejectResolver: "skip",
});
const map = await generator.generate();
if (!map || !map.layers.some(layer => layer.name === "ridge")) throw Error("No woodland layer");
writeFileSync(resolve(output, "markers.json"), JSON.stringify(markers));
