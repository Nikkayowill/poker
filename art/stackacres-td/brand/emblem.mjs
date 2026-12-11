// Draws the StackAcres Play-card emblem and writes public/brand/stackacres/emblem.webp.
//   node art/stackacres-td/brand/emblem.mjs
// One ear of corn in its husk on a hill. Smooth artwork like the wordmark,
// not pixel art. Needs Playwright's Chromium and python3 with Pillow.
import { chromium } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import fs from "node:fs";
import path from "node:path";

const here = path.dirname(fileURLToPath(import.meta.url));
const out = process.env.OUT || path.resolve(here, "../../../public/brand/stackacres/emblem.webp");

const INK = "#3a1c10";
const CREAM = "#fff3d6";

/** Kernel rows for the cob: offset rows of small gold ovals, clipped to the cob outline. */
function kernels() {
  const k = [];
  for (let row = 0; row < 9; row++) {
    const y = 52 + row * 13;
    for (let c = -3; c <= 3; c++) {
      const x = 128 + c * 14 + (row % 2 ? 7 : 0);
      k.push(`<ellipse cx="${x}" cy="${y}" rx="7.2" ry="6.2" fill="url(#kernel)" stroke="#b9700f" stroke-width="2"/>`);
    }
  }
  return k.join("");
}

const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256" width="256" height="256">
  <defs>
    <clipPath id="tile"><rect width="256" height="256" rx="58"/></clipPath>
    <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#2f86e8"/><stop offset=".6" stop-color="#8fd3ff"/><stop offset="1" stop-color="#ffe9a8"/>
    </linearGradient>
    <radialGradient id="sun" cx="50%" cy="50%" r="50%">
      <stop offset="0" stop-color="#fff6c8" stop-opacity=".95"/><stop offset=".5" stop-color="#ffe27a" stop-opacity=".45"/><stop offset="1" stop-color="#ffe27a" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="hill" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7fd84e"/><stop offset="1" stop-color="#3f9a2c"/></linearGradient>
    <linearGradient id="hill2" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5cbc3a"/><stop offset="1" stop-color="#2f7f26"/></linearGradient>
    <linearGradient id="kernel" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffe784"/><stop offset="1" stop-color="#f2a925"/></linearGradient>
    <linearGradient id="husk" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#c4f25a"/><stop offset="1" stop-color="#4bb82c"/></linearGradient>
    <linearGradient id="husk2" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#a6e44a"/><stop offset="1" stop-color="#3da526"/></linearGradient>
    <linearGradient id="blade" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#6cc83a"/><stop offset="1" stop-color="#2f8a24"/></linearGradient>
    <linearGradient id="gloss" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".5"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>
  </defs>

  <g clip-path="url(#tile)">
    <rect width="256" height="256" fill="url(#sky)"/>
    <ellipse cx="128" cy="124" rx="120" ry="110" fill="url(#sun)"/>
    <!-- clouds -->
    <g fill="#fff" opacity=".92">
      <ellipse cx="52" cy="52" rx="22" ry="9"/><ellipse cx="68" cy="46" rx="14" ry="9"/>
      <ellipse cx="206" cy="42" rx="20" ry="8"/><ellipse cx="192" cy="37" rx="12" ry="8"/>
    </g>
    <!-- hills with crop rows -->
    <path d="M-10 168 C 40 138, 110 144, 150 160 C 190 138, 232 140, 270 156 V270 H-10 Z" fill="url(#hill2)"/>
    <path d="M-10 200 C 50 170, 130 176, 176 196 C 212 180, 242 182, 270 192 V270 H-10 Z" fill="url(#hill)"/>
    <g fill="none" stroke="#2f7f26" stroke-width="3" stroke-linecap="round" opacity=".6">
      <path d="M8 214 C 60 196, 120 198, 168 214"/><path d="M-4 230 C 60 210, 130 212, 190 232"/><path d="M24 246 C 80 228, 150 230, 220 250"/>
    </g>

    <g transform="rotate(-7 128 170)">
      <!-- leaf blades behind the ear -->
      <path d="M128 200 C 92 196, 50 170, 34 120 C 66 130, 110 150, 128 200 Z" fill="url(#blade)" stroke="${INK}" stroke-width="7" stroke-linejoin="round"/>
      <path d="M128 200 C 164 196, 206 170, 222 120 C 190 130, 146 150, 128 200 Z" fill="url(#blade)" stroke="${INK}" stroke-width="7" stroke-linejoin="round"/>
      <!-- the ear -->
      <clipPath id="cob"><path d="M128 36 C 154 40, 166 78, 164 124 C 162 158, 146 176, 128 178 C 110 176, 94 158, 92 124 C 90 78, 102 40, 128 36 Z"/></clipPath>
      <path d="M128 36 C 154 40, 166 78, 164 124 C 162 158, 146 176, 128 178 C 110 176, 94 158, 92 124 C 90 78, 102 40, 128 36 Z" fill="#f6b92e"/>
      <g clip-path="url(#cob)">${kernels()}
        <path d="M104 52 C 98 80, 98 110, 104 138" fill="none" stroke="#fff" stroke-opacity=".5" stroke-width="5" stroke-linecap="round"/>
      </g>
      <path d="M128 36 C 154 40, 166 78, 164 124 C 162 158, 146 176, 128 178 C 110 176, 94 158, 92 124 C 90 78, 102 40, 128 36 Z" fill="none" stroke="${INK}" stroke-width="7" stroke-linejoin="round"/>
      <!-- husk wrapped round the bottom -->
      <path d="M128 206 C 84 202, 78 160, 90 128 C 104 142, 122 160, 128 206 Z" fill="url(#husk)" stroke="${INK}" stroke-width="7" stroke-linejoin="round"/>
      <path d="M128 206 C 172 202, 178 160, 166 128 C 152 142, 134 160, 128 206 Z" fill="url(#husk)" stroke="${INK}" stroke-width="7" stroke-linejoin="round"/>
      <path d="M128 206 C 112 184, 110 164, 128 146 C 146 164, 144 184, 128 206 Z" fill="url(#husk2)" stroke="${INK}" stroke-width="7" stroke-linejoin="round"/>
      <path d="M100 168 C 100 158, 104 148, 110 142" fill="none" stroke="#fff" stroke-opacity=".5" stroke-width="4" stroke-linecap="round"/>
    </g>

    <rect x="0" y="0" width="256" height="128" fill="url(#gloss)" opacity=".28"/>
  </g>
  <rect x="2.5" y="2.5" width="251" height="251" rx="55" fill="none" stroke="${INK}" stroke-width="5"/>
</svg>`;

const SAVE = `import sys
from PIL import Image
im = Image.open(sys.argv[1]).convert("RGBA")
im.save(sys.argv[2], "WEBP", quality=92, method=6)`;

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 256, height: 256 }, deviceScaleFactor: 2 });
const page = await ctx.newPage();
await page.setContent(`<body style="margin:0;background:transparent">${svg}</body>`);
const png = out.replace(/\.webp$/, ".tmp.png");
await page.screenshot({ path: png, omitBackground: true });
execFileSync("python3", ["-I", "-c", SAVE, png, out], { stdio: "inherit" });
if (process.env.KEEP_PNG) console.log("png kept at", png);
else fs.unlinkSync(png);
await browser.close();
console.log("wrote", out);
