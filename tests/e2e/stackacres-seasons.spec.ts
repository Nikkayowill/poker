import { test, expect } from "./fixtures";
import { admitGuest, pickSaveOne, standAt } from "./farm";

test("StackAcres owns the score from the title through the shop", async ({ context, page }) => {
  await admitGuest(context);
  const music: string[] = [];
  page.on("request", (request) => {
    const path = new URL(request.url()).pathname;
    if (/^\/(sounds\/StackChips_Track|audio\/stackacres\/(?!sfx\/))/.test(path)) music.push(path);
  });
  await page.addInitScript(() => {
    localStorage.setItem("sa-ray-welcomed", "1");
    const sources = new Set<AudioBufferSourceNode>();
    const start = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (...args) {
      if (this.loop && (this.buffer?.duration ?? 0) > 30) {
        sources.add(this);
        this.addEventListener("ended", () => sources.delete(this));
      }
      start.apply(this, args);
    };
    Object.assign(window, { activeMusic: () => [...sources].filter((s) => s.context.state === "running").length });
  });
  const active = () => page.evaluate(() => (window as Window & { activeMusic?: () => number }).activeMusic?.());
  await page.goto("/games/stackacres?intro=1");
  await page.locator(".sa-play-menu").getByRole("button", { name: "Settings" }).click({ timeout: 30_000 });
  await expect.poll(active).toBe(1);
  expect(music).toEqual(["/audio/stackacres/seasons/waiting.mp3"]);
  const toggle = page.getByRole("button", { name: /^Farm music/ });
  await toggle.click();
  await expect.poll(active).toBe(0);
  expect(await page.evaluate(() => localStorage.getItem("stackacresMusicMuted"))).toBe("true");
  await toggle.click();
  await expect.poll(active).toBe(1);
  await page.getByRole("button", { name: "Close settings" }).click();
  await pickSaveOne(page);
  const film = page.locator(".sa-intro audio");
  await expect(film).toHaveAttribute("src", "/stackacres/films/arrival-seasons.mp3", { timeout: 30_000 });
  await expect.poll(active).toBe(0);
  await expect.poll(() => film.evaluate((el: HTMLAudioElement) => el.currentTime)).toBeGreaterThan(0);
  await page.getByRole("button", { name: "Skip", exact: true }).click();
  await page.waitForFunction(() => "__stackacres" in window, null, { timeout: 60_000 });
  await standAt(page, "grocery", { x: 224, y: 240 });
  await expect.poll(() => music.at(-1)).toBe("/audio/stackacres/seasons/cozy-store.mp3");
  await expect.poll(active).toBe(1);
  expect(music.every((path) => path.startsWith("/audio/stackacres/seasons/"))).toBe(true);
});
