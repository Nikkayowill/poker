// One palette sampled from all four plates. The same lookup is used across cuts.
const palette = [
  0x100b0e, 0x190a15, 0x2c1016, 0x1a2711, 0x342c14, 0x111a2a, 0x290c24, 0x31132a, 0x37132a, 0x0a2937,
  0x342b2b, 0x372737, 0x37233a, 0x501416, 0x6d1318, 0x502d15, 0x6d2b17, 0x4c172d, 0x6f1727, 0x4e332e,
  0x712f2b, 0x394421, 0x524915, 0x6f5014, 0x56472f, 0x704c30, 0x756623, 0x16324e, 0x2f374e, 0x26395f,
  0x4e344a, 0x58345f, 0x6e3b4a, 0x074953, 0x01525c, 0x0a545c, 0x23555e, 0x31486b, 0x514a4f, 0x78444b,
  0x794654, 0x6e5051, 0x6b665d, 0x4f536d, 0x705769, 0x736b70, 0x8e3114, 0xa3201a, 0x8f1927, 0x8e342d,
  0xaf2d2d, 0xd72f18, 0xcc3030, 0x904d12, 0xaf5110, 0xa16d15, 0x914d31, 0xad4f35, 0x926b2e, 0xb06e2f,
  0xd15311, 0xec5e1c, 0xd16e13, 0xee7212, 0xcb5433, 0xd06f2f, 0x923947, 0xcd3a44, 0x8e4e4a, 0x854c55,
  0x8a5459, 0x965759, 0xad574a, 0x926b52, 0xb16a54, 0x8d5b64, 0xa45c64, 0x916c6c, 0xae7169, 0xc95946,
  0xed5a53, 0xd0704f, 0xe67750, 0xc97966, 0x769675, 0xaf8b2b, 0xf28e13, 0xe2a41f, 0xd18e2f, 0xf0912b,
  0xf4af30, 0xfbd31f, 0xf8ca36, 0xa88c62, 0xd48a54, 0xe88857, 0xf09353, 0xd2ac5c, 0xf7ac56, 0xd38c6b,
  0xeb966b, 0xf6ae6f, 0xa6cd6c, 0xf8ce4f, 0xf5e157, 0xfbcd70, 0xfdea71, 0x7a338a, 0x3c589b, 0x4a5a94,
  0x576593, 0x6d6d8e, 0x4c5ca0, 0x5469ae, 0x6f73b1, 0x5d71c1, 0x7479c5, 0x9574a0, 0xa370bc, 0x2daab3,
  0x6aa1a6, 0x74c4bc, 0x219cc9, 0x13b8cf, 0x1ab8c9, 0x26bbca, 0x35bdca, 0x64acc9, 0x13c1d5, 0x3ac0ca,
  0x52c3cb, 0x6ec7cf, 0x71d3e4, 0x968e8e, 0xac9492, 0x9f9fa6, 0xb089ae, 0xb2b1aa, 0xd08d92, 0xd0b292,
  0xf1b48b, 0xdc95a1, 0xcab7af, 0xf3b0b1, 0x8ec4b6, 0xacc7a8, 0xf7ce91, 0xfbea92, 0xd4c9ac, 0xf9d6a8,
  0xf4cfb0, 0xfce9b3, 0x8e88cc, 0xb196ca, 0xaeafd5, 0xd5a9cd, 0x8ec8d2, 0xaccbd1, 0xe0d5d1, 0xfbefce,
  0x100e17, 0x211b30, 0x45253a, 0x193451, 0x074755, 0xfffbd0, 0xffc366,
];

function colorTable() {
  const map = new Uint32Array(32768);
  for (let i = 0; i < map.length; i++) {
    const r = (i >> 10) * 8 + 4;
    const g = ((i >> 5) & 31) * 8 + 4;
    const b = (i & 31) * 8 + 4;
    let best = Infinity;
    for (const color of palette) {
      const distance = 2 * (r - (color >> 16)) ** 2 + 3 * (g - ((color >> 8) & 255)) ** 2 + (b - (color & 255)) ** 2;
      if (distance < best) {
        best = distance;
        map[i] = color;
      }
    }
  }
  return map;
}

let table: Uint32Array | undefined;
const dither = [-5, 2, 5, -2];
const channel = (v: number) => Math.min(255, Math.max(0, v)) >> 3;

/** Ordered 2x2 shading anchored to the output grid, never to the moving camera. */
export function gradePlate(c: CanvasRenderingContext2D) {
  const colors = table ??= colorTable();
  const { width, height } = c.canvas;
  const image = c.getImageData(0, 0, width, height);
  const pixels = image.data;
  for (let y = 0, i = 0; y < height; y++) {
    for (let x = 0; x < width; x++, i += 4) {
      const offset = dither[(y & 1) * 2 + (x & 1)];
      const color = colors[(channel(pixels[i] + offset) << 10) |
        (channel(pixels[i + 1] + offset) << 5) | channel(pixels[i + 2] + offset)];
      pixels[i] = color >> 16;
      pixels[i + 1] = (color >> 8) & 255;
      pixels[i + 2] = color & 255;
    }
  }
  c.putImageData(image, 0, 0);
}

// Column masks, top pixel first. Drawing these after the grade keeps text out of the plates.
const letters: Record<string, number[]> = {
  A: [126,9,9,9,126], C: [62,65,65,65,34], D: [127,65,65,34,28], E: [127,73,73,73,65],
  G: [62,65,73,73,122], K: [127,8,20,34,65], N: [127,2,12,16,127], R: [127,9,25,41,70],
  S: [38,73,73,73,50], T: [1,1,127,1,1], W: [63,64,56,64,63], Y: [3,4,120,4,3],
  a: [32,84,84,84,120], c: [56,68,68,68], d: [56,68,68,72,127], e: [56,84,84,84,24],
  f: [4,126,5,1], h: [127,8,4,4,120], i: [125], k: [127,16,40,68], l: [63,64],
  m: [124,4,120,4,120], o: [56,68,68,68,56], p: [252,36,36,36,24], r: [124,8,4,4],
  s: [72,84,84,36], t: [4,63,68,64], u: [60,64,64,32,124], y: [28,160,160,160,124],
  " ": [0,0], ".": [64], ",": [128,64],
};

function label(c: CanvasRenderingContext2D, text: string, center: number, top: number, size: number) {
  const glyphs = Array.from(text, ch => letters[ch]);
  let x = center - Math.floor((glyphs.reduce((n, glyph) => n + glyph.length + 1, 0) - 1) * size / 2);
  for (const glyph of glyphs) {
    for (const mask of glyph) {
      for (let row = 0; row < 8; row++) {
        if (mask & (1 << row)) c.fillRect(x, top + row * size, size, size);
      }
      x += size;
    }
    x += size;
  }
}

export function arrivalTitles(c: CanvasRenderingContext2D, t: number) {
  const dialogue = t >= 19.2 && t < 21.4 ? "There you are." :
    t >= 26.4 && t < 29.5 ? "Kept this for you." :
    t >= 30 && t < 33 ? "Welcome home, kiddo." : null;
  if (dialogue) {
    c.fillStyle = "#191528";
    c.fillRect(93, 136, 134, 29);
    c.fillRect(91, 138, 138, 25);
    c.fillStyle = "#e19d57";
    c.fillRect(94, 137, 132, 1);
    c.fillRect(94, 163, 132, 1);
    label(c, "GRANDDADDY RAY", 160, 141, 1);
    c.fillStyle = "#fff3ce";
    label(c, dialogue, 160, 152, 1);
  }
  if (t >= 38.75 && t < 44.3) {
    c.globalAlpha = Math.min(1, Math.floor(12 * Math.min(t - 38.75, 44.3 - t)) / 8);
    c.fillStyle = "#402032";
    for (let y = -1; y <= 3; y++) {
      for (let x = -1; x <= 1; x++) label(c, "StackAcres", 193 + x, 47 + y, 3);
    }
    c.fillStyle = "#cf7835";
    label(c, "StackAcres", 193, 48, 3);
    c.fillStyle = "#ffedaf";
    label(c, "StackAcres", 193, 47, 3);
    c.fillStyle = "#fffcdc";
    c.fillRect(97, 55, 7, 1);
    c.fillRect(100, 52, 1, 7);
    c.fillRect(282, 55, 7, 1);
    c.fillRect(285, 52, 1, 7);
  }
}
