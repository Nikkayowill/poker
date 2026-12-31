import { expect, test } from "./fixtures";
import { admitGuest, openSave, standAt } from "./farm";
import { VINCE_SCENES } from "@/lib/stackacres/talk/scenes/vince";
import type { StackAcresWorldCallbacks } from "@/components/arcade/stackacres/world-contract";

const DAY_MS = 86_400_000;

type Town = {
  __stackacres: {
    scene: {
      npcSprites: Map<string, { sprite: { x: number; y: number; visible: boolean } }>;
      startTalk: (name: string) => boolean;
      callbacks: Pick<StackAcresWorldCallbacks, "storyChapters" | "talkSituation">;
      walkers: { pose: (name: string, day: number, hour: number, rainy: boolean) => { x: number; y: number } | null };
    };
  };
};

test("Vince can tell a refused chapter again immediately and remembers the successful retry after reload", async ({ context, page }) => {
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

  const meetVince = async () => {
    await standAt(page, "city", { x: 860, y: 648 });
    const { x, y } = await page.evaluate(() => {
      const { sprite } = (window as unknown as Town).__stackacres.scene.npcSprites.get("vince")!;
      return { x: sprite.x, y: sprite.y };
    });
    await standAt(page, "city", { x: x - 14, y: y + 8 });
    await page.evaluate(() => (window as unknown as Town).__stackacres.scene.startTalk("vince"));
  };
  const card = page.locator('[data-dock-card="town-vince"]');
  const said = card.locator(".sa-speech-line .sr-only");
  const pick = (name: string) => card.getByRole("button", { name }).click();

  const chapter = VINCE_SCENES[0];
  const hearChapter = async () => {
    await meetVince();
    await expect(said).toHaveText(chapter.opens);
    await pick(chapter.ask);
    await pick(chapter.beats[0].replies!.at(-1)!.label);
    await expect(said).toContainText(chapter.beats[1].say);
    await pick(chapter.beats[1].replies![0].label);
    await expect(said).toContainText(chapter.beats[2].say);
  };
  const offered = () => page.evaluate(() => (window as unknown as Town).__stackacres.scene.callbacks.talkSituation("vince").chapter);

  await openSave(page, { hour: 11 });
  const refusal = Promise.withResolvers<void>();
  await page.route("**/api/stackacres/actions", async (route) => {
    if (route.request().postDataJSON().action !== "hear-story") return route.continue();
    await refusal.promise;
    await route.fulfill({ status: 429, headers: { "Retry-After": "1" } });
  });
  const sent = page.waitForRequest((r) => r.url().endsWith("/api/stackacres/actions") && r.postDataJSON().action === "hear-story");
  await hearChapter();
  expect((await sent).postDataJSON()).toMatchObject({ npc: "vince", chapter: 1 });
  await expect.poll(offered).toBeNull();
  refusal.resolve();
  await expect(page.getByText("Too many taps. Give it 1s.")).toBeVisible();
  await expect.poll(offered).toBe(1);
  await page.unroute("**/api/stackacres/actions");

  const saved = page.waitForResponse((response) => response.url().includes("/api/stackacres/actions") && (response.request().postData() ?? "").includes("hear-story"));
  await hearChapter();
  expect((await (await saved).json()).friendship.vince).toMatchObject({ points: 10, storyChapter: 1, storyToday: true });
  await expect.poll(offered).toBeNull();

  await openSave(page, { hour: 11 });
  await meetVince();
  await expect(said).not.toHaveText("");
  await expect(said).not.toHaveText(chapter.opens);
});

test("Elsie's whole story, earned a gift a day: each scene waits its turn, and her day changes the morning after", async ({ context, page }) => {
  test.setTimeout(240_000);
  const profileId = await admitGuest(context);
  const cookies = (await context.cookies()).filter((c) => c.path === "/api/admin");
  await context.addCookies(cookies.map((c) => ({ ...c, path: "/api/dev" })));
  expect((await context.request.get("/api/dev/chrono-delorean")).ok()).toBe(true);
  const grant = await context.request.post("/api/admin/stackacres-items", { data: { profileId, item: "wood", delta: 90 } });
  expect(grant.ok(), await grant.text()).toBe(true);
  const act = async (data: Record<string, unknown>) => {
    const res = await context.request.post("/api/stackacres/actions", { data });
    expect(res.ok(), await res.text()).toBe(true);
    return (await res.json()) as { friendship: { elsie: { points: number; storyChapter: number; storyToday: boolean; firstGift: unknown } }; gift?: { outcome: string } };
  };
  const hear = async (chapter: number) => (await act({ action: "hear-story", npc: "elsie", chapter })).friendship.elsie.storyChapter;
  const meet = async (hour?: number) => {
    await openSave(page, hour === undefined ? {} : { hour });
    await standAt(page, "city", { x: 860, y: 648 });
    const at = await page.evaluate(() => { const s = (window as unknown as Town).__stackacres.scene.npcSprites.get("elsie")!.sprite; return { x: s.x, y: s.y, visible: s.visible }; });
    expect(at.visible).toBe(true);
    await standAt(page, "city", { x: at.x - 14, y: at.y + 8 });
    await page.evaluate(() => (window as unknown as Town).__stackacres.scene.startTalk("elsie"));
  };
  const card = page.locator('[data-dock-card="town-elsie"]');
  const said = card.locator(".sa-speech-line .sr-only");

  for (let day = 1; day <= 75; day += 1) {
    const given = await act({ action: "give-gift", npc: "elsie", item: "wood" });
    expect(given.gift?.outcome).toBe("gifted");
    expect(given.friendship.elsie.points).toBe(day);
    if (day === 1) expect((await act({ action: "give-gift", npc: "elsie", item: "wood" })).gift?.outcome).toBe("already-gifted-today");
    if (day === 5) expect(await hear(1)).toBe(0);
    if (day === 8) {
      await meet(11);
      await expect(said).toHaveText("The first thing you gave me was the wood. I remember firsts.");
    }
    if (day === 9) { expect(await hear(1)).toBe(1); expect(await hear(2)).toBe(1); }
    if (day === 10) expect(await hear(2)).toBe(1);
    if (day === 24) { expect(await hear(2)).toBe(2); expect(await hear(3)).toBe(2); }
    if (day === 45) expect(await hear(3)).toBe(3);
    if (day === 46) expect(await hear(4)).toBe(3);
    if (day < 75) expect((await context.request.post("/api/dev/chrono-delorean", { data: { op: "advance", deltaMs: DAY_MS } })).ok()).toBe(true);
  }

  await meet(11);
  await expect(said).toHaveText("Don't look yet. Okay. Look. No, wait. Okay.");
  await card.getByRole("button", { name: "What am I looking at?" }).click();
  await card.getByRole("button", { name: "For the bakery?" }).click();
  const saved = page.waitForResponse((r) => r.url().includes("/api/stackacres/actions") && (r.request().postData() ?? "").includes("hear-story"));
  await card.getByRole("button", { name: "I'm proud of you" }).click();
  await expect(said).toContainText("Oh. I'm going to keep that one. Pierre tried one.");
  expect((await (await saved).json()).friendship.elsie).toMatchObject({ points: 75, storyChapter: 4, storyToday: true });
  expect(await page.evaluate(() => (window as unknown as Town).__stackacres.scene.callbacks.storyChapters("elsie"))).toBe(3);

  expect((await context.request.post("/api/dev/chrono-delorean", { data: { op: "advance", deltaMs: DAY_MS } })).ok()).toBe(true);
  await openSave(page);
  const after = await page.evaluate(() => {
    const { scene } = (window as unknown as Town).__stackacres;
    return { chapters: scene.callbacks.storyChapters("elsie"), mateoKnows: scene.callbacks.talkSituation("maya").stories.elsie, at8: scene.walkers.pose("elsie", 2, 8, true), at16: scene.walkers.pose("elsie", 2, 16, true), sunday: scene.walkers.pose("elsie", 7, 10, true) };
  });
  expect(after.chapters).toBe(4);
  expect(after.mateoKnows).toBe(4);
  expect(Math.hypot(after.at8!.x - 1785, after.at8!.y - 671)).toBeLessThan(24);
});
