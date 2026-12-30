import { expect, test } from "./fixtures";
import { admitGuest, openSave, standAt } from "./farm";

const DAY_MS = 86_400_000;

test("a friend made over five days tells their story, and it is still told after a reload", async ({ context, page }) => {
  test.setTimeout(150_000);
  const profileId = await admitGuest(context);
  const cookies = (await context.cookies()).filter((cookie) => cookie.path === "/api/admin");
  await context.addCookies(cookies.map((cookie) => ({ ...cookie, path: "/api/dev" })));
  test.skip(!(await context.request.get("/api/dev/chrono-delorean")).ok(), "Start the server with CHRONO_DELOREAN_MODE=1 to move its clock");

  expect((await context.request.post("/api/admin/stackacres-items", { data: { profileId, item: "wood", delta: 5 } })).ok()).toBe(true);
  for (let gift = 0; gift < 5; gift += 1) {
    const given = await context.request.post("/api/stackacres/actions", { data: { action: "give-gift", npc: "vince", item: "wood" } });
    expect((await given.json()).gift).toMatchObject({ outcome: "gifted", points: 2 * (gift + 1) });
    expect((await context.request.post("/api/dev/chrono-delorean", { data: { op: "advance", deltaMs: DAY_MS } })).ok()).toBe(true);
  }

  type Handle = { __stackacres: { scene: { npcSprites: Map<string, { sprite: { x: number; y: number } }>; startTalk: (name: string) => boolean } } };
  const meetVince = async () => {
    await standAt(page, "city", { x: 860, y: 648 });
    const { x, y } = await page.evaluate(() => {
      const { sprite } = (window as unknown as Handle).__stackacres.scene.npcSprites.get("vince")!;
      return { x: sprite.x, y: sprite.y };
    });
    await standAt(page, "city", { x: x - 14, y: y + 8 });
    await page.evaluate(() => (window as unknown as Handle).__stackacres.scene.startTalk("vince"));
  };
  const card = page.locator('[data-dock-card="town-vince"]');
  const said = card.locator(".sa-speech-line .sr-only");
  const pick = (name: string) => card.getByRole("button", { name }).click();

  await openSave(page, { hour: 11 });
  await meetVince();
  await expect(said).toHaveText("Kid. Quick question. When'd you last look behind your stove?");
  await pick("Behind it?");
  await pick("Why do you ask?");
  await expect(said).toContainText("That's not why, though. Mine started behind the stove.");
  const saved = page.waitForResponse((response) => response.url().includes("/api/stackacres/actions") && (response.request().postData() ?? "").includes("hear-story"));
  await pick("Was anyone hurt?");
  await expect(said).toContainText("Everybody got out.");
  expect((await (await saved).json()).friendship.vince).toMatchObject({ points: 10, storyChapter: 1, storyToday: true });

  await openSave(page, { hour: 11 });
  await meetVince();
  await expect(said).not.toHaveText("");
  await expect(said).not.toContainText("Quick question");
});
