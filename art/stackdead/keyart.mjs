// Renders art/stackdead/keyart.html to the images under public/stackstrike/.
//   node art/stackdead/keyart.mjs [name ...]
// With no names it renders everything. Needs Playwright's Chromium and python3 with Pillow
// (Chromium only writes PNG; the big images are re-saved as WebP).
import { chromium } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";
import fs from "node:fs";
import path from "node:path";

const here = path.dirname(fileURLToPath(import.meta.url));
const outDir = process.env.OUT_DIR || path.resolve(here, "../../public/stackstrike");
const pageUrl = pathToFileURL(path.join(here, "keyart.html")).href;

// name: scene in keyart.html, viewport, device scale, file, transparent, trim to the drawn pixels, optional page query
const JOBS = {
  logo: { scene: "logo", w: 1400, h: 600, scale: 0.65, file: "logo.webp", alpha: true, trim: true },
  wordmark: { scene: "logo", w: 1400, h: 600, scale: 0.3, file: "wordmark.webp", alpha: true, trim: true },
  key: { scene: "key", w: 1200, h: 540, scale: 2, file: "keyart.webp" },
  thumb: { scene: "thumb", w: 1200, h: 630, scale: 1, file: "thumbnail.png" },
  icon: { scene: "icon", w: 512, h: 512, scale: 1, file: "icon-512.png", alpha: true },
  card: { scene: "icon", w: 512, h: 512, scale: 0.5, file: "card.png", alpha: true },
  apple: { scene: "icon", w: 512, h: 512, scale: 180 / 512, file: "apple-touch-icon.png", query: "&square=1" },
};

// Saves a WebP; with a third argument, first crops to the pixels that are actually drawn.
const SAVE = `import sys
from PIL import Image
im = Image.open(sys.argv[1])
if len(sys.argv) > 3 and sys.argv[3]:
    im = im.convert("RGBA")
    box = im.getchannel("A").point(lambda a: 255 if a > 6 else 0).getbbox()
    im = im.crop(box)
    print("trimmed to", im.size[0], "x", im.size[1])
im.save(sys.argv[2], "WEBP", quality=90, method=6)`;

const names = process.argv.length > 2 ? process.argv.slice(2) : Object.keys(JOBS);
const browser = await chromium.launch();
for (const name of names) {
  const job = JOBS[name];
  if (!job) throw new Error(`unknown image ${name}`);
  const ctx = await browser.newContext({ viewport: { width: job.w, height: job.h }, deviceScaleFactor: job.scale });
  const page = await ctx.newPage();
  page.on("pageerror", (e) => console.log("page error:", e.message));
  await page.goto(`${pageUrl}?scene=${job.scene}${job.query ?? ""}`);
  await page.waitForSelector("html[data-ready]", { state: "attached", timeout: 8000 });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(400);
  const target = path.join(outDir, job.file);
  const png = job.file.endsWith(".webp") ? target.replace(/\.webp$/, ".tmp.png") : target;
  await page.screenshot({ path: png, omitBackground: Boolean(job.alpha) });
  if (png !== target) {
    execFileSync("python3", ["-I", "-c", SAVE, png, target, job.trim ? "1" : ""], { stdio: "inherit" });
    fs.unlinkSync(png);
  }
  await ctx.close();
  console.log("wrote", job.file);
}
await browser.close();
