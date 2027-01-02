import { test, expect } from "./fixtures";
import { admitGuest, pickSaveOne } from "./farm";

test("Ray's welcome leaves both walkers and the replay controls clear", async ({ context, page }) => {
  const paintings: string[] = [];
  page.on("request", request => {
    if (/films\/(valley|porch)\.webp/.test(request.url())) paintings.push(request.url());
  });
  const stage = () => page.evaluate(() => {
    const { scene } = (window as unknown as { __stackacres: { scene: {
      cameras: { main: { id: number; zoom: number } };
      cameraState: () => { zoom: number };
      farmerPoint: () => { x: number; y: number };
      player: { cameraFilter: number };
      arrivalLane: object | null;
    } } }).__stackacres;
    const camera = scene.cameras.main;
    return {
      lane: !!scene.arrivalLane,
      masked: !!(scene.player.cameraFilter & camera.id),
      zoomRestored: camera.zoom === scene.cameraState().zoom,
      feet: scene.farmerPoint(),
    };
  });
  await admitGuest(context);
  await page.goto("/games/stackacres?intro=1");
  await pickSaveOne(page);
  const movie = page.getByRole("dialog", { name: "Homecoming" });
  const audio = movie.locator("audio");
  await expect.poll(() => audio.evaluate((track: HTMLAudioElement) => track.currentTime), { timeout: 30_000 }).toBeGreaterThan(0);
  await audio.evaluate((track: HTMLAudioElement) => {
    track.pause();
    track.currentTime = 29;
  });
  const speech = movie.locator(".sa-intro-speech");
  await expect(speech).toContainText("fence");
  await speech.click();
  await expect(page.locator(".sa-world canvas")).toBeVisible();
  const during = await stage();
  expect(during).toMatchObject({ lane: true, masked: true });
  expect(paintings).toEqual([]);
  for (const [width, height] of [[1280, 720], [844, 390], [568, 320], [960, 540]]) {
    await page.setViewportSize({ width, height });
    const box = (await speech.boundingBox())!;
    const controls = (await movie.locator(".sa-intro-actions").boundingBox())!;
    expect(box.x + box.width).toBeLessThan(controls.x);
    // The top of a 2x48px farmer cell at the gate, including room for a hat.
    const scale = Math.min(width / 640, height / 360);
    expect(box.y + box.height).toBeLessThan(height / 2 + (281 - 88 - 180) * scale);
    await expect(page.locator(".sa-world [data-npc-speech]:visible")).toHaveCount(0);
  }
  await movie.getByRole("button", { name: "Restart" }).click();
  await expect(speech).toHaveCount(0);
  await expect.poll(() => audio.evaluate((track: HTMLAudioElement) => track.currentTime)).toBeLessThan(1);
  await page.keyboard.press("Escape");
  await expect(movie).toHaveCount(0);
  await expect.poll(stage).toEqual({ lane: false, masked: false, zoomRestored: true, feet: during.feet });
});
