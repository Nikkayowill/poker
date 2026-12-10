// Renders wordmark-smooth.html to public/brand/stackacres/title.webp.
//   node art/stackacres-td/brand/wordmark-smooth.mjs
// Needs Playwright's Chromium and python3 with Pillow.
import { chromium } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";
import fs from "node:fs";
import path from "node:path";

const here = path.dirname(fileURLToPath(import.meta.url));
const out = process.env.OUT || path.resolve(here, "../../../public/brand/stackacres/title.webp");
const SAVE = `import sys
from PIL import Image
im = Image.open(sys.argv[1]).convert("RGBA")
im = im.crop(im.getchannel("A").point(lambda a: 255 if a > 6 else 0).getbbox())
print("trimmed to", im.size)
im.save(sys.argv[2], "WEBP", quality=92, method=6)`;

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1400, height: 600 }, deviceScaleFactor: 0.4 });
const page = await ctx.newPage();
page.on("pageerror", (e) => console.log("page error:", e.message));
await page.goto(pathToFileURL(path.join(here, "wordmark-smooth.html")).href);
await page.waitForSelector("html[data-ready]", { state: "attached", timeout: 8000 });
await page.evaluate(() => document.fonts.ready);
await page.waitForTimeout(400);
const png = out.replace(/\.webp$/, ".tmp.png");
await page.screenshot({ path: png, omitBackground: true });
execFileSync("python3", ["-I", "-c", SAVE, png, out], { stdio: "inherit" });
fs.unlinkSync(png);
await browser.close();
