// Native 16px scenery. Run from the repo root after the city, farmyard and room exports.
// Build separate prop sheets so these details can share the existing depth and fade rules.
import { readFileSync, writeFileSync } from "node:fs";
import sharp from "sharp";

const root = "public/stackacres-td/areas";
const ink = "392d42", iron = "54536a", brass = "edab52", cream = "ffe7a0";
let seed = 241;
function rand(n) {
  seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
  return Math.floor(seed / 4294967296 * n);
}

let layer;
function start(left, top, width, height) {
  layer = { left, top, width, height, pixels: Buffer.alloc(width * height * 4) };
}
function box(x, y, w, h, hex) {
  const { left, top, width, height, pixels } = layer;
  const color = parseInt(hex.length === 6 ? hex + "ff" : hex, 16);
  for (let j = Math.max(0, y - top); j < Math.min(height, y - top + h); j++) {
    for (let i = Math.max(0, x - left); i < Math.min(width, x - left + w); i++) {
      pixels.writeUInt32BE(color, (j * width + i) * 4);
    }
  }
}
function frame(x, y, w, h, rim, fill) {
  box(x, y, w, h, rim);
  box(x + 1, y + 1, w - 2, h - 2, fill);
}
function lantern(x, y) {
  box(x - 1, y - 10, 3, 4, ink);
  box(x - 3, y - 8, 7, 8, ink);
  box(x - 4, y - 7, 9, 2, ink);
  box(x - 2, y - 5, 5, 4, "f48a3e");
  box(x - 1, y - 5, 3, 3, cream);
  box(x - 2, y - 7, 4, 1, brass);
}
function glass(x, y, w, h) {
  frame(x, y, w, h, ink, "bc8056");
  frame(x + 2, y + 2, w - 4, h - 4, "70414a", "74bfd4");
  box(x + 3, y + 3, w - 6, 3, "5686ae");
  box(x + 3, y + h - 6, w - 6, 3, "afdfd3");
  for (let i = 0; i < h - 8; i++) {
    box(x + 4 + i, y + h - 5 - i, 2, 1, "d8f4e4");
    box(x + 9 + i, y + h - 5 - i, 1, 1, "caebdf");
  }
  box(x + w / 2 - 1, y + 2, 2, h - 4, "653c43");
  box(x + 2, y + h / 2, w - 4, 1, "653c43");
  frame(x - 2, y + h - 1, w + 4, 4, ink, "d29159");
  box(x, y + h, w, 1, "f5c173");
}
function hammer(x, y) {
  for (let i = 0; i < 10; i++) {
    box(x + i, y - i, 4, 3, ink);
  }
  for (let i = 0; i < 10; i++) {
    box(x + i + 1, y - i + 1, 2, 1, brass);
  }
  for (let i = 0; i < 8; i++) {
    box(x + 6 + i, y - 13 + i, 6, 3, ink);
  }
  for (let i = 0; i < 8; i++) {
    box(x + 7 + i, y - 12 + i, 4, 1, i < 5 ? "ebe3c4" : "90a1b2");
  }
}
function awning(x, y, count, color, shade) {
  const w = count * 6;
  box(x - 1, y - 1, w + 2, 13, ink);
  for (let i = 0; i < count; i++) {
    const left = x + 6 * i;
    box(left, y, 6, 11, i % 2 ? "bf895a" : shade);
    box(left, y, 6, 7, i % 2 ? "ffda93" : color);
    box(left, y + 6, 6, 1, i % 2 ? "fff0bc" : "86cbac");
    box(left + 1, y + 11, 4, 1, i % 2 ? "bf895a" : shade);
    box(left + 1, y + 12, 4, 1, ink);
  }
}

function workshop(room) {
  start(0, 0, 288, 192);
  box(0, 0, 288, 192, "262133");
  // Staggered oak boards, nail pairs and fine grain.
  for (let y = 32; y < 176; y += 8) {
    for (let x = 16 - rand(42); x < 272; x += 42) {
      box(x, y, 41, 7, ["ad6e4d", "ba8054", "b47953", "af7550"][rand(4)]);
      box(x, y, 41, 1, "d39460");
      box(x, y + 7, 42, 1, "805044");
      box(x + 1, y + 2, 1, 1, "784442");
      box(x + 1, y + 5, 1, 1, "784442");
      for (let n = 0; n < 4; n++) box(x + 3 + rand(26), y + 1 + rand(6), 2 + rand(10), 1, n % 2 ? "ce8b57" : "a06148");
    }
  }
  // Painted wainscot and heavy timber frame.
  for (let x = 0; x < 288; x += 6) {
    box(x, 0, 6, 34, "284250");
    box(x, 3, 5, 28, "386369");
    box(x, 3, 1, 28, "507c7b");
  }
  for (const x of [0, 272]) {
    frame(x, 0, 16, 192, ink, "673e40");
    box(x + 3, 0, 4, 191, "9f6040");
    for (let y = 16; y < 180; y += 32) frame(x + 1, y, 14, 5, ink, iron);
  }
  for (const y of [0, 176]) {
    frame(0, y, 288, 8, ink, "7c4740");
    box(1, y + 1, 286, 2, "c58752");
    for (let x = 6; x < 288; x += 16) box(x, y + 4, 2, 2, ink);
  }
  glass(26, 8, 48, 22);
  for (const x of [85, 170, 229]) lantern(x, 23);
  // Separate the main bench and the cutting station with woven work mats.
  function rug(x, y, w, h, edge, field) {
    for (let i = 2; i < w; i += 3) box(x + i, y - 2, 1, h + 4, "e2b06c");
    frame(x, y, w, h, ink, edge);
    frame(x + 3, y + 3, w - 6, h - 6, "ecb971", field);
    for (let j = 6; j < h - 5; j += 3) box(x + 5, y + j, w - 10, 1, edge);
    for (let i = 7; i < w - 5; i += 8) {
      box(x + i, y + h - 8, 3, 1, brass);
      box(x + i + 1, y + h - 9, 1, 3, brass);
    }
  }
  rug(86, 50, 88, 42, "24515b", "31666a");
  rug(182, 110, 84, 42, "7d4142", "a4523d");
  rug(26, 152, 44, 22, "24515b", "31666a");
  for (let y = 176; y < 192; y += 4) {
    box(32, y, 32, 4, "603d3b");
    box(32, y, 32, 2, "ca8851");
  }
  // A brass inlay points to the interactive bench.
  for (let i = 0; i < 6; i++) box(130 - 2 * i, 69 + i, i * 4 + 1, 2, cream);
  box(126, 75, 9, 4, cream);
  // Keep the door-to-bench aisle clear. Put the loose project by the lumber.
  // Set the toolbox on the cutting bench instead of behind it.
  const toolbox = room.props.find(p => p.frame === "i21_0");
  Object.assign(toolbox, { x: 242, y: 145, ay: 51, blocks: [] });
  const project = { i16_0: 85, i17_0: 53, i18_0: 92, i19_0: 61 };
  for (const p of room.props) {
    if (project[p.frame]) p.x = project[p.frame];
    if (p.frame === "i18_0") p.blocks = [[5, 7], [6, 7]];
    if (p.blocks.length) {
      for (let i = 0; i < 4; i++) box(p.x - p.ax + i, p.y - 2 + i, p.w, 1, i < 3 ? "68403b" : "905343");
    }
  }
  // Let the light from the mullioned window fall on the lumber bay.
  const { pixels, width } = layer;
  for (let j = 0; j < 72; j++) {
    for (let i = 0; i < 41; i++) {
      if ((i >= 19 && i <= 21) || (j >= 30 && j <= 34)) continue;
      const offset = ((36 + j) * width + 30 + i + Math.floor(j / 3)) * 4;
      const intensity = 1 - j / 72;
      for (const [channel, gain] of [42, 34, 14].entries()) {
        pixels[offset + channel] = Math.min(255, pixels[offset + channel] + Math.round(gain * intensity));
      }
    }
  }
  // Hang the tools on the exposed right wall, clear of the bench sprite.
  const tools = room.props.filter(p => /^i[1-4]_0$/.test(p.frame));
  tools.forEach((p, i) => { p.x = [235, 241, 249, 257, 263, 271][i]; p.y = 29; });
  room.lights = [85, 170, 229].map(x => ({ kind: "lamp", x, y: 20 }));
  room.lights.push({ kind: "lamp", x: 214, y: 112 });
}

function post(x, y) {
  frame(x - 3, y - 10, 7, 12, ink, "975442");
  box(x - 2, y - 8, 2, 9, "d6874f");
  box(x - 3, y - 4, 7, 3, iron);
  box(x - 2, y - 4, 4, 1, "a6a2a0");
  frame(x - 4, y - 11, 9, 5, ink, "f6be78");
  box(x - 1, y - 9, 3, 1, "b16640");
}
function deck(x, y, farm) {
  box(x - 4, y + 3, 40, 110, "22304b60");
  frame(x, y, 32, 112, ink, "5b3540");
  for (let j = 1; j < 110; j += 5) {
    box(x + 1, y + j, 30, 4, ["bd7648", "d48950", "bd7245", "cd8050"][rand(4)]);
    box(x + 1, y + j, 30, 1, "f1ad6c");
    box(x + 5 + rand(9), y + j + 2, 3 + rand(10), 1, "a56044");
    for (const a of [3, 28]) box(x + a, y + j + 2, 1, 1, iron);
  }
  for (const a of [0, 30]) {
    box(x + a, y, 2, 112, "744044");
    box(x + a, y, 1, 112, "dea05a");
    for (const j of [5, 55, 108]) post(x + a, y + j);
  }
  lantern(x + (farm ? 30 : 0), y - 6);
  lantern(x + (farm ? 0 : 30), y + 97);
  // Coiled rope and a white and vermilion life ring hung off the landward end.
  const cy = y + (farm ? 101 : 12);
  if (!farm) return;
  for (let i = 0; i < 36; i++) {
    const angle = i * Math.PI / 18;
    box(x - 6 + Math.round(Math.cos(angle) * 6), cy - 2 + Math.round(Math.sin(angle) * 6), 4, 4, ink);
  }
  for (let i = 0; i < 36; i++) {
    const angle = i * Math.PI / 18;
    const dx = Math.round(Math.cos(angle) * 6), dy = Math.round(Math.sin(angle) * 6);
    box(x - 5 + dx, cy - 1 + dy, 2, 2, i % 9 < 5 ? "fa5b39" : "fff3d1");
    box(x + 5 + dx, cy + dy, 1, 2, "76402e");
    box(x + 5 + dx, cy + dy, 1, 1, "ffca70");
  }
}
// Pennants strung between two tarred moorings, sagging in the middle.
function flags(x, y, span) {
  for (const side of [x, x + span]) {
    frame(side - 2, y - 31, 5, 31, ink, "a76340");
    box(side - 1, y - 30, 1, 26, "f1ad6c");
    post(side, y);
    frame(side - 3, y - 32, 7, 4, ink, brass);
  }
  for (let dx = 0; dx <= span; dx++) {
    const top = y - 27 + Math.round(6 * Math.sin(Math.PI * dx / span));
    box(x + dx, top, 1, 2, ink);
    const end = Math.abs(dx % 12 - 6);
    if (end <= 4 && dx < span - 1) {
      box(x + dx, top + 2, 1, 10 - end * 2, ["d44839", "ffc658", "34889b", "ffefbd"][Math.floor(dx / 12) % 4]);
      box(x + dx, top + 2, 1, 1, cream);
    }
  }
}

function ladder(x, y) {
  for (let i = 0; i < 3; i++) {
    frame(x, y + i * 5, 12, 3, "313953", "bfab86");
  }
  for (const side of [x, x + 9]) {
    frame(side, y - 4, 3, 18, "3e3c52", "dedcc3");
    box(side - 2, y + 13, 6, 1, "99e0da");
  }
}

function reeds(x, y) {
  box(x - 11, y, 24, 2, "216c80");
  box(x - 7, y + 3, 9, 1, "a1e1cf");
  for (let j = 0; j < 11; j++) {
    const dx = x + rand(16) - 8, h = 4 + rand(9);
    for (let k = 0; k < h; k++) {
      const left = dx + Math.floor((j % 3 - 1) * k / 3);
      box(left, y - k, 2, 1, "245653");
      box(left, y - k, 1, 1, k < 4 ? "53903d" : "b2c944");
    }
    if (j % 3 === 1) {
      box(dx, y - h - 4, 2, 5, "864032");
      box(dx, y - h - 4, 1, 3, brass);
    }
  }
}
function lilies(x, y) {
  for (const [dx, dy] of [[-5, 5], [6, 3], [0, 0]]) {
    box(x + dx - 3, y + dy - 1, 8, 4, "226769");
    box(x + dx - 4, y + dy, 10, 2, "216a60");
    box(x + dx - 3, y + dy - 1, 7, 3, "68ae54");
    box(x + dx - 2, y + dy - 1, 4, 1, "b0d357");
  }
  box(x - 2, y - 3, 5, 3, "d36284");
  box(x - 3, y - 4, 7, 2, "ffafae");
  box(x - 1, y - 5, 3, 3, "fff2ce");
}
function ripples(x, y, w, h, count) {
  for (let i = 0; i < count; i++) {
    const a = x + rand(w), b = y + rand(h);
    box(a, b, 4 + rand(10), 1, "67c5c8");
    box(a + 3, b + 2, 2 + rand(6), 1, i % 3 ? "2c93a6" : "b3e3cf");
  }
}

// The canal reaches the east edge, isolating its dry south bank. Align a
// two-tile footbridge with the clearing between the moored boats.
const bridge = { x: 86, y: 57, width: 2, height: 5 };
function footbridge(tile) {
  const left = bridge.x * tile, top = bridge.y * tile;
  const w = bridge.width * tile, h = bridge.height * tile;
  frame(left, top - 4, w, h + 8, ink, "693e40");
  for (let j = -4; j < h + 4; j += 4) {
    box(left + 1, top + j, w - 2, 3, j % 8 ? "c67d4f" : "b76b43");
    box(left + 1, top + j, w - 2, 1, "eeb36c");
    box(left + 4 + rand(9), top + j + 1, 3 + rand(8), 1, "9b5a43");
  }
  for (const dx of [0, w - 1]) {
    frame(left + dx - 2, top - 4, 5, h + 8, ink, "8a4b39");
    box(left + dx - 1, top - 4, 1, h + 8, "ffd28a");
    for (const j of [0, h / 2, h]) post(left + dx, top + j);
  }
}

// World tile bounds of the street-level walls, inclusive. Floors above these
// rows are scenery. Keep the exported door openings and fire engine apron.
const walls = {
  postoffice: [28, 10, 35, 12],
  "home:manager": [1, 15, 6, 17],
  "home:mabel": [6, 15, 13, 17],
  "home:gus": [14, 15, 21, 17],
  "home:priya": [47, 18, 56, 20],
  "home:hank": [58, 18, 64, 20],
  "home:tomas": [1, 31, 7, 33],
  "home:lena": [1, 57, 8, 59],
  tailor: [25, 22, 30, 24],
  grocery: [32, 22, 37, 24],
  bakery: [39, 23, 45, 25],
  inn: [11, 30, 18, 34],
  salebarn: [59, 35, 66, 38],
  chapel: [2, 42, 6, 44],
  elevator: [54, 50, 60, 52],
  generalstore: [38, 50, 44, 52],
  millrow: [45, 50, 51, 52],
  mill: [64, 51, 65, 53],
  markethall: [18, 50, 35, 53],
  gym: [69, 19, 75, 21],
  policestation: [77, 19, 83, 21],
  firestation: [85, 16, 100, 20],
  restaurant: [45, 33, 51, 36],
};

async function cityFootprints(area, dir) {
  // The movement grid already bounds the map. Only open water needs a
  // terrain mask. The old perimeter, canopy and park rail masks hid paths.
  area.ambient.pond = area.ambient.pond.filter(([x, y]) =>
    x < bridge.x || x >= bridge.x + bridge.width || y < bridge.y || y >= bridge.y + bridge.height);
  area.blocked = area.ambient.pond.map(([x, y]) => [x, y]);
  const buildings = area.props.filter(p => walls[p.tag] && p.blocks.length);
  for (const p of buildings) {
    const [west, back, east, front] = walls[p.tag];
    p.blocks = p.blocks.filter(([x, y]) => west <= x && x <= east && back <= y && y <= front);
  }

  // Some yards were dressed before the tall houses went in. Don't leave a
  // second, invisible wall of fence, sheds or tree trunks under the roofs.
  for (const p of area.props) {
    if (buildings.includes(p) || !p.blocks.length) continue;
    if (p.frame === "c162_0") p.blocks = [[14, 56], [17, 56]]; // pergola feet
    if (p.frame === "c138_0") p.blocks = [[9, 49], [10, 49]]; // flower shelf
    if (p.frame === "c123_0") p.blocks = p.blocks.filter(([, y]) => y === 39);
    if (p.frame === "c134_0" || p.frame === "c135_0") p.blocks = []; // open lean-to
    p.blocks = p.blocks.filter(([x, y]) => !buildings.some(b =>
      b.y > p.y && (y + 0.5) * area.tile >= b.y - b.ay &&
      (x + 0.5) * area.tile >= b.x - b.ax && (x + 0.5) * area.tile < b.x - b.ax + b.w));
  }

  // A sliver of trim, a wheel or a couple of transparent pixels across a
  // tile boundary don't warrant blocking a whole adjacent square.
  const { frames } = JSON.parse(readFileSync(dir + "/props.json"));
  const { data, info } = await sharp(dir + "/props.png").extractChannel("alpha").raw().toBuffer({ resolveWithObject: true });
  const tile = area.tile;
  for (const p of area.props) {
    if (!p.blocks.length || p.sway) continue;
    if (p.tag === "crane") p.blocks = []; // small fish sign beside the shop
    if (p.tag === "cross") p.blocks = p.blocks.filter(([, y]) => y >= 30); // statue plinth
    const frame = frames[p.frame].frame;
    p.blocks = p.blocks.filter(([x, y]) => {
      const left = x * tile - (p.x - p.ax), top = y * tile - (p.y - p.ay);
      let solid = 0;
      for (let v = Math.max(0, top); v < Math.min(top + tile, frame.h); v++) {
        for (let u = Math.max(0, left); u < Math.min(left + tile, frame.w); u++) {
          if (data[(frame.y + v) * info.width + frame.x + u] >= 96) solid++;
        }
      }
      return solid >= tile * tile / 8;
    });
  }
}

// Each sheet uses a vertical strip. Place the flat layers after the existing
// farm dock, but below all standing scenery, the farmer and visiting anglers.
async function exportArea(name, paint) {
  if (process.argv[2] && process.argv[2] !== name) return;
  const dir = root + "/" + name;
  const area = JSON.parse(readFileSync(dir + "/area.json"));
  const atlas = "decor:" + name;
  area.props = area.props.filter(p => p.atlas !== atlas);
  const images = [], frames = {};
  let width = 0, height = 0;
  function place(frame, flat = false) {
    const { left, top, width: w, height: h, pixels } = layer;
    images.push({ input: pixels, raw: { width: w, height: h, channels: 4 }, left: 0, top: height });
    frames[frame] = { frame: { x: 0, y: height, w, h }, rotated: false, trimmed: false,
      spriteSourceSize: { x: 0, y: 0, w, h }, sourceSize: { w, h } };
    width = Math.max(width, w);
    height += h + 2;
    area.props.push({ frame, frames: [frame], atlas, x: left + w / 2, y: top + h,
      ax: w / 2, ay: h, w, h, scale: 1, flat, blocks: [] });
  }
  // `drop` is how far below the flame its light meets the ground, for a lantern lower than a street lamp.
  function lamp(x, y, drop) {
    if (!area.lights.some(l => l.x === x && l.y === y)) area.lights.push({ kind: "lamp", x, y, ...(drop === undefined ? {} : { drop }) });
  }
  if (name === "city") await cityFootprints(area, dir);
  paint(area, place, lamp);
  if (images.length) {
    await sharp({ create: { width, height, channels: 4, background: "#00000000" } })
      .composite(images).png().toFile(dir + "/decor.png");
    writeFileSync(dir + "/decor.json", JSON.stringify({ frames, meta: { image: "decor.png", size: { w: width, h: height } } }));
  } else {
    const { width, height, pixels } = layer;
    await sharp(pixels, { raw: { width, height, channels: 4 } })
      .resize(width * 2, height * 2, { kernel: "nearest" }).png().toFile(dir + "/ground-0.png");
  }
  writeFileSync(dir + "/area.json", JSON.stringify(area));
}

await exportArea("workshop", workshop);
await exportArea("homestead", (area, place, lamp) => {
  start(12, 18, 584, 182);
  // Preserve the original reeds and dock grain after removing the painted wave lines.
  seed = 779701017;
  for (const [x, y] of [[46, 142], [106, 113], [193, 86], [288, 119], [441, 114], [503, 90], [558, 78]]) reeds(x, y);
  for (const [x, y] of [[75, 119], [105, 82], [217, 95], [238, 122], [310, 96], [460, 89], [480, 78], [545, 48]]) lilies(x, y);
  deck(384, 80, true);
  ladder(394, 75);
  flags(415, 125, 36);
  lamp(414, 71, 10);
  lamp(384, 172, 4);
  place("lake-landing", true);

  // Shallow banks only. Keep the plank crossing and the casting lane clear.
  const pond = new Set(area.ambient.pond.map(([x, y]) => x + "," + y));
  for (const [name, left, top, w, h] of [["spring", 44, 39, 16, 10], ["brook", 70, 6, 42, 78]]) {
    start(left * 16, top * 16, w * 16, h * 16);
    for (const [x, y] of area.ambient.pond) {
      if (x < left || x >= left + w || y < top || y >= top + h || (y >= 31 && y <= 35)) continue;
      const bank = !pond.has((x - 1) + "," + y) || !pond.has((x + 1) + "," + y);
      if (bank && !rand(3)) reeds(x * 16 + 8, y * 16 + 8);
      else if (!bank && !rand(12)) lilies(x * 16 + 8, y * 16 + 7);
    }
    place(name, true);
  }

});

await exportArea("city", (area, place, lamp) => {
  start(584, 858, 1112, 166);
  ripples(636, 947, 425, 40, 110);
  ripples(725, 995, 245, 24, 35);
  ripples(1076, 921, 521, 55, 145);
  for (const [x, y] of [[616, 952], [636, 936], [655, 991], [676, 1007], [1000, 908], [1040, 992]]) reeds(x, y);
  for (let x = 1096; x < 1610; x += 22 + rand(64)) {
    reeds(x, 917 + rand(4));
    reeds(x + 16, 986 + rand(4));
    if (rand(3)) lilies(x - 7, 973);
  }
  for (const [x, y] of [[629, 969], [677, 976], [685, 952], [987, 987], [1047, 923]]) lilies(x, y);
  // Timber retaining wall follows the stepped stone quay.
  for (const [from, to, y] of [[672, 736, 912], [736, 784, 896], [816, 896, 896], [896, 976, 912], [976, 1056, 896]]) {
    for (let x = from; x < to; x += 8) {
      frame(x, y - 6, 9, 9, "483546", "915140");
      box(x + 1, y - 4, 2, 5, "b7734b");
      box(x, y + 3, 8, 2, "287c91");
      box(x + rand(4), y + 5, 4, 1, "79c6c4");
    }
    frame(from, y - 7, to - from, 5, ink, "d18a53");
    box(from + 1, y - 6, to - from - 2, 1, "ffcf82");
    for (let x = from + 4; x < to; x += 32) post(x, y + 1);
  }
  deck(784, 880, false);
  ladder(794, 986);
  flags(606, 937, 48);
  flags(982, 898, 60);
  lamp(784, 870, 10);
  lamp(814, 974, 4);
  footbridge(area.tile);
  place("quay", true);

  // Leave the head of the pier clear for the lantern.
  area.props.find(p => p.frame === "c149_0").x = 757;
  // Mill Row's former blank fascia, above the pier.
  start(718, 706, 116, 142);
  frame(739, 721, 74, 44, ink, "a66043");
  frame(742, 724, 68, 38, brass, "234355");
  for (let y = 729; y < 758; y += 5) box(744, y, 64, 1, "2e5261");
  for (const x of [749, 789]) {
    box(x, 742, 13, 2, brass);
    box(x + 3, 746, 7, 1, brass);
  }
  hammer(766, 749);
  awning(728, 780, 16, "288584", "245261");
  for (const x of [733, 818]) {
    lantern(x, 810);
    lamp(x, 807);
  }
  place("mill-row");
});
