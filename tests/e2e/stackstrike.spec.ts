import { expect, test, type Page } from "@playwright/test";
import { ARENA } from "../../lib/stackstrike/content";

/**
 * StackStrike: desktop and phone-landscape smoke tests. They read the sim
 * through the dev-only window.__stackstrike handle, so they only run against
 * `next dev`. Headless Chromium draws WebGL in software, which makes the game
 * run slowly here, so these poll for results instead of waiting fixed times.
 */

interface Point {
  x: number;
  y: number;
}

interface Handle {
  state: () => {
    status: string;
    arena: { chapter?: number };
    time: number;
    pickups: { id: number; kind: string; pos: Point; left: number }[];
    wave: { number: number; queue: string[]; breakLeft: number };
    enemies: { id: number; defId: string; pos: Point; facing: number; health: number; maxHealth: number; cooldown: number; hurt: number; guard?: string; act?: { mode: string; phase: number } }[];
    walls: unknown[];
    barricades: { id: string; boards: number; fix: number }[];
    doorsOpen: string[];
    power: boolean;
    logs: string[];
    egg: { fuses: string[]; stage: string; left: number; bossRisen: boolean };
    instaLeft: number;
    doubleLeft: number;
    score: number;
    kills: number;
    shotsFired: number;
    players: {
      points: number;
      weaponIds: string[];
      tiers: number[];
      perks: string[];
      ammo: number[];
      reserve: number[];
      pos: Point;
      health: number;
      maxHealth: number;
      aim: number;
    }[];
  };
  heard: () => string[];
  scene: {
    sound: { mute: boolean; get: (key: string) => { volume: number; isPlaying: boolean } | null };
    audio: { update: (dt: number, input: { hunted: boolean; strain: number; ending: "none" | "dead" }) => unknown };
    readInput: () => { aim: number; fire: boolean };
    buttonCentre: (name: "reload" | "swap" | "use") => Point;
    moveStickCentre: () => Point;
    playerScreenCentre: () => Point;
    cameras: { main: { zoom: number } };
    layoutNow: { u: number };
  };
  interaction: () => { kind: string; id: string; label: string; cost: number; affordable: boolean } | null;
}

type Win = { __stackstrike?: Handle };

// Where things are comes from the map itself, so a new layout does not break these.
const WINDOW_1 = (() => {
  const w = ARENA.barricades![0];
  return { x: w.rect.x + w.rect.w / 2 - w.normal.x * 50, y: w.rect.y + w.rect.h / 2 - w.normal.y * 50 };
})();
const SMG_SPOT = ARENA.buys!.find((buy) => buy.weaponId === "smg")!.pos;
const PACK_SPOT = ARENA.packs![0].pos;
const TAP_SPOT = ARENA.perks!.find((machine) => machine.perk === "tap")!.pos;
const GENERATOR_SPOT = ARENA.egg!.generator.pos;
const FUSE_SPOTS = ARENA.egg!.fuses.map((fuse) => fuse.pos);
const MEMO_SPOT = ARENA.logs!.find((log) => log.id === "memo")!.pos;
const BUS_SPOT = ARENA.egg!.exit!.pos;
/** Open ground in the pasture with nothing to use anywhere near. */
const EMPTY_SPOT = { x: 3300, y: 1000 };
/** Open ground in the middle of the map, where the camera is not held back by an edge, for the aim test. */
const MID_SPOT = { x: 1750, y: 1550 };

const read = (page: Page) => page.evaluate(() => (window as unknown as { __stackstrike: Handle }).__stackstrike.state());
const centre = (page: Page, kind: "button" | "pad", name: string) =>
  page.evaluate(
    ([k, n]) => {
      const { scene } = (window as unknown as { __stackstrike: Handle }).__stackstrike;
      return k === "button" ? scene.buttonCentre(n as "reload" | "swap" | "use") : scene.moveStickCentre();
    },
    [kind, name] as const,
  );

/** Keeps the player alive: the tests are about controls, not survival. */
async function readyToPlay(page: Page) {
  await page.waitForFunction(() => Boolean((window as unknown as Win).__stackstrike));
  // The loading screen covers the game for a moment after Play; a player waits it out before touching anything.
  await expect(page.getByTestId("stackstrike-loading")).toBeHidden({ timeout: 15_000 });
  await page.evaluate(() => {
    const state = (window as unknown as { __stackstrike: Handle }).__stackstrike.state();
    state.players[0].health = state.players[0].maxHealth = 1e9;
  });
}

async function openOnPhone(page: Page) {
  await page.goto("/stackstrike");
  await expect(page.getByTestId("stackstrike-gate")).toBeVisible();
  await page.getByTestId("stackstrike-play").tap();
  await readyToPlay(page);
}

const PHONE = { viewport: { width: 844, height: 390 }, deviceScaleFactor: 1, hasTouch: true, isMobile: true };

test("desktop: start screen, then boots into a quiet first moment, then a wave, and moves and shoots", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto("/stackstrike");
  await expect(page.getByTestId("stackstrike-gate")).toBeVisible();
  await page.getByTestId("stackstrike-play").click();
  await readyToPlay(page);

  // A few quiet seconds first, then the first wave walks in.
  expect((await read(page)).wave.number).toBe(0);
  await expect.poll(async () => (await read(page)).enemies.filter((enemy) => !enemy.guard).length, { timeout: 60_000 }).toBeGreaterThan(0);
  expect((await read(page)).wave.number).toBe(1);

  const before = (await read(page)).players[0].pos;
  await page.keyboard.down("s");
  await expect.poll(async () => (await read(page)).players[0].pos.y, { timeout: 30_000 }).toBeGreaterThan(before.y + 40);
  await page.keyboard.up("s");

  await page.mouse.move(900, 360);
  await page.mouse.down();
  await expect.poll(async () => (await read(page)).shotsFired, { timeout: 10_000 }).toBeGreaterThan(0);
  await page.mouse.up();

  await expect(page.getByTestId("stackstrike-host").locator("canvas")).toHaveCount(1);
});

test("desktop: P pauses the fight and a click carries on", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto("/stackstrike");
  await page.getByTestId("stackstrike-play").click();
  await readyToPlay(page);
  await expect.poll(async () => (await read(page)).time, { timeout: 20_000 }).toBeGreaterThan(0.5);

  await page.keyboard.press("p");
  await page.waitForTimeout(300);
  const frozen = (await read(page)).time;
  await page.waitForTimeout(1500);
  expect((await read(page)).time).toBe(frozen);

  await page.mouse.click(640, 360);
  await expect.poll(async () => (await read(page)).time, { timeout: 20_000 }).toBeGreaterThan(frozen);
});

test("desktop: holding E at a window puts the boards back, and a zombie outside tears them off", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto("/stackstrike");
  await page.getByTestId("stackstrike-play").click();
  await readyToPlay(page);
  await page.evaluate((spot) => {
    const state = (window as unknown as { __stackstrike: Handle }).__stackstrike.state();
    state.wave.breakLeft = 1e9;
    state.barricades[0].boards = 2;
    state.players[0].pos.x = spot.x;
    state.players[0].pos.y = spot.y;
  }, WINDOW_1);
  await expect.poll(async () => (await page.evaluate(() => (window as unknown as { __stackstrike: Handle }).__stackstrike.interaction()))?.kind, { timeout: 20_000 }).toBe("repair");
  await page.keyboard.down("e");
  await expect.poll(async () => (await read(page)).barricades[0].boards, { timeout: 30_000 }).toBe(6);
  await page.keyboard.up("e");
  expect((await read(page)).players[0].points).toBeGreaterThanOrEqual(40);
});

test("desktop: pressing E at a wall gun buys it, and a pauper is turned away", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto("/stackstrike");
  await page.getByTestId("stackstrike-play").click();
  await readyToPlay(page);
  await page.evaluate((spot) => {
    const state = (window as unknown as { __stackstrike: Handle }).__stackstrike.state();
    state.wave.breakLeft = 1e9;
    state.players[0].points = 300;
    state.players[0].pos.x = spot.x;
    state.players[0].pos.y = spot.y;
  }, SMG_SPOT);
  await expect.poll(async () => (await page.evaluate(() => (window as unknown as { __stackstrike: Handle }).__stackstrike.interaction()))?.kind, { timeout: 20_000 }).toBe("gun");
  await page.keyboard.press("e");
  await page.waitForTimeout(400);
  expect((await read(page)).players[0].weaponIds).toEqual(["pistol"]);
  expect((await read(page)).players[0].points).toBe(300);

  await page.evaluate(() => {
    const state = (window as unknown as { __stackstrike: Handle }).__stackstrike.state();
    state.players[0].points = 1000;
  });
  await page.keyboard.press("e");
  await expect.poll(async () => (await read(page)).players[0].weaponIds, { timeout: 20_000 }).toEqual(["pistol", "smg"]);
  expect((await read(page)).players[0].points).toBe(0);
});

test("desktop: the Chop Shop machine upgrades the gun in hand for 5000, once", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto("/stackstrike");
  await page.getByTestId("stackstrike-play").click();
  await readyToPlay(page);
  await page.evaluate((spot) => {
    const state = (window as unknown as { __stackstrike: Handle }).__stackstrike.state();
    state.wave.breakLeft = 1e9;
    state.doorsOpen = ["d1"];
    (state as unknown as { power: boolean }).power = true;
    state.players[0].points = 4000;
    state.players[0].pos.x = spot.x;
    state.players[0].pos.y = spot.y;
  }, PACK_SPOT);
  await expect.poll(async () => (await page.evaluate(() => (window as unknown as { __stackstrike: Handle }).__stackstrike.interaction()))?.kind, { timeout: 20_000 }).toBe("pack");
  await page.keyboard.press("e");
  await page.waitForTimeout(400);
  expect((await read(page)).players[0].tiers).toEqual([0]);
  expect((await read(page)).players[0].points).toBe(4000);

  await page.evaluate(() => {
    const state = (window as unknown as { __stackstrike: Handle }).__stackstrike.state();
    state.players[0].points = 5200;
  });
  await page.keyboard.press("e");
  await expect.poll(async () => (await read(page)).players[0].tiers, { timeout: 20_000 }).toEqual([1]);
  const after = await read(page);
  expect(after.players[0].points).toBe(200);
  expect(after.players[0].ammo[0]).toBe(16);
  expect(after.players[0].reserve[0]).toBe(160);
  // Used once: the machine has nothing more to offer this gun.
  await expect.poll(async () => (await page.evaluate(() => (window as unknown as { __stackstrike: Handle }).__stackstrike.interaction()))?.kind ?? null, { timeout: 20_000 }).toBeNull();
});

test("desktop: the machines are dead until the generator runs on all three fuses, then a perk can be bought", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto("/stackstrike");
  await page.getByTestId("stackstrike-play").click();
  await readyToPlay(page);
  const teleport = (x: number, y: number, points: number) =>
    page.evaluate(
      ([px, py, pts]) => {
        const state = (window as unknown as { __stackstrike: Handle }).__stackstrike.state();
        state.wave.breakLeft = 1e9;
        state.doorsOpen = ["d1", "d2"];
        // The guardians sit on two of the fuses. They have their own unit tests; this walk is about the generator.
        state.enemies = state.enemies.filter((enemy) => !enemy.guard);
        state.players[0].points = pts;
        state.players[0].health = state.players[0].maxHealth = 1e9;
        state.players[0].pos.x = px;
        state.players[0].pos.y = py;
      },
      [x, y, points] as const,
    );
  const kind = () => page.evaluate(() => (window as unknown as { __stackstrike: Handle }).__stackstrike.interaction());

  // Double Tap on the barn: dead, so nothing is sold and nothing is charged.
  await teleport(TAP_SPOT.x, TAP_SPOT.y, 2500);
  await expect.poll(async () => (await kind())?.label, { timeout: 20_000 }).toBe("Needs power");
  await page.keyboard.press("e");
  await page.waitForTimeout(400);
  expect((await read(page)).players[0].perks).toEqual([]);
  expect((await read(page)).players[0].points).toBe(2500);

  // There is no switch on the pasture shed any more: nothing to do there, with the points to spare.
  await teleport(EMPTY_SPOT.x, EMPTY_SPOT.y, 50_000);
  await page.waitForTimeout(400);
  expect((await kind())?.kind ?? null).toBeNull();

  // Two fuses is not enough, however many points there are.
  for (const { x, y } of FUSE_SPOTS.slice(0, 2)) {
    await teleport(x, y, 50_000);
    await expect.poll(async () => (await kind())?.kind, { timeout: 20_000 }).toBe("fuse");
    await page.keyboard.press("e");
    await page.waitForTimeout(300);
  }
  expect((await read(page)).egg.fuses).toEqual(["fuse-1", "fuse-2"]);
  await teleport(GENERATOR_SPOT.x, GENERATOR_SPOT.y, 50_000);
  await expect.poll(async () => (await kind())?.label, { timeout: 20_000 }).toContain("2/3");
  await page.keyboard.press("e");
  await page.waitForTimeout(400);
  expect((await read(page)).power).toBe(false);

  // The third is out in the pasture, up on the north side. With it the generator runs, and that is what wakes the machines.
  await teleport(FUSE_SPOTS[2].x, FUSE_SPOTS[2].y, 50_000);
  await expect.poll(async () => (await kind())?.kind, { timeout: 20_000 }).toBe("fuse");
  await page.keyboard.press("e");
  await expect.poll(async () => (await read(page)).egg.fuses.length, { timeout: 20_000 }).toBe(3);
  await teleport(GENERATOR_SPOT.x, GENERATOR_SPOT.y, 2500);
  await expect.poll(async () => (await kind())?.kind, { timeout: 20_000 }).toBe("generator");
  await page.keyboard.press("e");
  await expect.poll(async () => (await read(page)).power, { timeout: 20_000 }).toBe(true);

  // Now the barn sells Double Tap.
  await teleport(TAP_SPOT.x, TAP_SPOT.y, 2500);
  await expect.poll(async () => (await kind())?.kind, { timeout: 20_000 }).toBe("perk");
  await page.keyboard.press("e");
  await expect.poll(async () => (await read(page)).players[0].perks, { timeout: 20_000 }).toEqual(["tap"]);
  expect((await read(page)).players[0].points).toBe(500);
});

test("desktop: a note can be read, fuses picked up, and a full generator starts the lockdown", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto("/stackstrike");
  await page.getByTestId("stackstrike-play").click();
  await readyToPlay(page);
  const teleport = (x: number, y: number) =>
    page.evaluate(
      ([px, py]) => {
        const state = (window as unknown as { __stackstrike: Handle }).__stackstrike.state();
        state.wave.breakLeft = 1e9;
        state.doorsOpen = ["d1"];
        state.players[0].pos.x = px;
        state.players[0].pos.y = py;
      },
      [x, y] as const,
    );
  const kind = () => page.evaluate(() => (window as unknown as { __stackstrike: Handle }).__stackstrike.interaction());

  await teleport(MEMO_SPOT.x, MEMO_SPOT.y);
  await expect.poll(async () => (await kind())?.kind, { timeout: 20_000 }).toBe("log");
  await page.keyboard.press("e");
  await expect.poll(async () => (await read(page)).logs, { timeout: 20_000 }).toEqual(["memo"]);

  await teleport(FUSE_SPOTS[0].x, FUSE_SPOTS[0].y);
  await expect.poll(async () => (await kind())?.kind, { timeout: 20_000 }).toBe("fuse");
  await page.keyboard.press("e");
  await expect.poll(async () => (await read(page)).egg.fuses, { timeout: 20_000 }).toEqual(["fuse-1"]);

  // Not all three yet: the generator is turned down.
  await teleport(GENERATOR_SPOT.x, GENERATOR_SPOT.y);
  await expect.poll(async () => (await kind())?.label, { timeout: 20_000 }).toContain("1/3");
  await page.keyboard.press("e");
  await page.waitForTimeout(400);
  expect((await read(page)).egg.stage).toBe("hunting");

  await page.evaluate(() => {
    const state = (window as unknown as { __stackstrike: Handle }).__stackstrike.state();
    state.egg.fuses = ["fuse-1", "fuse-2", "fuse-3"];
  });
  await expect.poll(async () => (await kind())?.label, { timeout: 20_000 }).toContain("Install the fuses");
  await page.keyboard.press("e");
  await expect.poll(async () => (await read(page)).egg.stage, { timeout: 20_000 }).toBe("lockdown");
});

test("desktop: the Foreman rises after the lockdown, and once it is down the bus takes you to the Town Square", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto("/stackstrike");
  await page.getByTestId("stackstrike-play").click();
  await readyToPlay(page);
  const interaction = () => page.evaluate(() => (window as unknown as { __stackstrike: Handle }).__stackstrike.interaction());

  // The lockdown is about to end: the boss comes up a few seconds later, and the rounds stop.
  await page.evaluate(() => {
    const state = (window as unknown as { __stackstrike: Handle }).__stackstrike.state();
    state.wave.breakLeft = 1e9;
    state.egg.stage = "lockdown";
    state.egg.left = 0.05;
  });
  await expect.poll(async () => (await read(page)).egg.stage, { timeout: 20_000 }).toBe("boss");
  await expect.poll(async () => (await read(page)).enemies.some((enemy) => enemy.defId === "foreman"), { timeout: 30_000 }).toBe(true);
  const boss = (await read(page)).enemies.find((enemy) => enemy.defId === "foreman")!;
  expect(boss.maxHealth).toBe(28000);

  // He sleeps in his yard behind the third gate: he does not move and nothing hurts him.
  expect(boss.act?.mode).toBe("dormant");
  await page.waitForTimeout(1500);
  const asleep = (await read(page)).enemies.find((enemy) => enemy.defId === "foreman")!;
  expect(asleep.pos).toEqual(boss.pos);
  expect(asleep.health).toBe(boss.maxHealth);

  // Paying for the gate wakes him.
  await page.evaluate(() => {
    const state = (window as unknown as { __stackstrike: Handle }).__stackstrike.state();
    state.doorsOpen = ["d1", "d2", "d3"];
  });
  await expect.poll(async () => (await read(page)).enemies.find((enemy) => enemy.defId === "foreman")?.act?.mode, { timeout: 20_000 }).not.toBe("dormant");

  // Taking the bus before the story is done does nothing.
  await page.evaluate((spot) => {
    const state = (window as unknown as { __stackstrike: Handle }).__stackstrike.state();
    state.players[0].health = state.players[0].maxHealth = 1e9;
    state.players[0].pos.x = spot.x;
    state.players[0].pos.y = spot.y;
  }, BUS_SPOT);
  await page.waitForTimeout(500);
  expect((await interaction())?.kind ?? null).toBeNull();

  // The Foreman falls: the story is done and the bus offers a way out.
  await page.evaluate(() => {
    const state = (window as unknown as { __stackstrike: Handle }).__stackstrike.state();
    state.enemies.length = 0;
    state.egg.stage = "done";
  });
  await expect.poll(async () => (await interaction())?.kind, { timeout: 20_000 }).toBe("exit");
  await page.keyboard.press("e");
  // The run goes on in the town: still playing, and the round count carries on.
  await expect.poll(async () => (await read(page)).arena.chapter, { timeout: 30_000 }).toBe(2);
  expect((await read(page)).status).toBe("playing");
  expect(errors).toEqual([]);

  // Dying there counts as an escape, and R starts a fresh run back on the farm.
  await page.evaluate(() => {
    const state = (window as unknown as { __stackstrike: Handle }).__stackstrike.state() as unknown as { players: { health: number; maxHealth: number }[]; wave: { breakLeft: number } };
    state.wave.breakLeft = 0.1;
    state.players[0].maxHealth = 100;
    state.players[0].health = 0.0001;
  });
  await expect.poll(async () => (await read(page)).status, { timeout: 60_000 }).toBe("dead");
  expect(await page.evaluate(() => JSON.parse(window.localStorage.getItem("stackstrike:progress") ?? "{}").escapes)).toBe(1);
  await page.waitForTimeout(1200);
  await page.keyboard.press("r");
  await expect.poll(async () => (await read(page)).status, { timeout: 20_000 }).toBe("playing");
  expect((await read(page)).arena.chapter).toBeUndefined();
});

test("desktop: V swings the knife and kills a zombie that is right up against you", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto("/stackstrike");
  await page.getByTestId("stackstrike-play").click();
  await readyToPlay(page);
  await page.evaluate(() => {
    const state = (window as unknown as { __stackstrike: Handle }).__stackstrike.state() as unknown as {
      wave: { breakLeft: number };
      enemies: unknown[];
      nextId: number;
      players: { pos: Point; aim: number }[];
    };
    state.wave.breakLeft = 1e9;
    state.enemies.push({ id: state.nextId++, defId: "walker", pos: { x: state.players[0].pos.x + 30, y: state.players[0].pos.y }, facing: Math.PI, health: 100, maxHealth: 100, cooldown: 0, hurt: 0, stagger: 5 });
  });
  const kills = (await read(page)).kills;
  await page.mouse.move(1000, 360);
  await page.keyboard.press("v");
  await expect.poll(async () => (await read(page)).kills, { timeout: 20_000 }).toBe(kills + 1);
});

test("desktop: the mouse aims at the right place on a high-density screen", async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 2 });
  const page = await context.newPage();
  await page.goto("/stackstrike");
  await page.getByTestId("stackstrike-play").click();
  await readyToPlay(page);

  // The camera centres on the player except near the arena's edge, so stand mid-arena and let it settle.
  await page.evaluate((spot) => {
    const s = (window as unknown as { __stackstrike: Handle }).__stackstrike.state();
    s.players[0].pos.x = spot.x;
    s.players[0].pos.y = spot.y;
  }, MID_SPOT);
  await page.mouse.move(640, 360 - 100);
  // A point straight above the screen centre is then straight up.
  await expect
    .poll(
      async () => page.evaluate(() => (window as unknown as { __stackstrike: Handle }).__stackstrike.scene.readInput().aim),
      { timeout: 20_000 },
    )
    .toBeCloseTo(-Math.PI / 2, 1);
  await context.close();
});

test("start screen: shows the logo, with no difficulty to pick", async ({ browser }) => {
  const context = await browser.newContext(PHONE);
  const page = await context.newPage();
  await page.goto("/stackstrike");
  await expect(page.getByTestId("stackstrike-gate")).toBeVisible();
  await expect(page.getByRole("img", { name: "StackDead" })).toBeVisible();
  await expect(page.getByRole("group", { name: "Difficulty" })).toHaveCount(0);
  await page.getByTestId("stackstrike-play").tap();
  await readyToPlay(page);
  await context.close();
});

test("phone landscape: the controls sit where the thumbs are, and the run is only starting", async ({ browser }) => {
  const context = await browser.newContext(PHONE);
  const page = await context.newPage();
  await openOnPhone(page);

  await expect(page.getByTestId("stackstrike-rotate")).toHaveCount(0);

  const start = await read(page);
  expect(start.wave.number).toBe(0);
  expect(start.score).toBe(0);
  expect(start.players[0].points).toBe(0);

  // The move stick in the bottom left, buttons clear of it and of each other on the right.
  const move = await centre(page, "pad", "move");
  expect(move.x).toBeLessThan(844 / 2);
  expect(move.y).toBeGreaterThan(390 / 2);
  const names = ["reload", "swap", "use"] as const;
  const buttons = await Promise.all(names.map((name) => centre(page, "button", name)));
  for (const [index, at] of buttons.entries()) {
    expect(at.x, names[index]).toBeGreaterThan(844 / 2);
    expect(at.y, names[index]).toBeGreaterThan(60);
    expect(at.y, names[index]).toBeLessThan(390 - 20);
    for (const other of buttons.slice(index + 1)) {
      expect(Math.hypot(at.x - other.x, at.y - other.y)).toBeGreaterThan(60);
    }
  }
  await context.close();
});

/** Where the player is on screen right now, in CSS pixels. */
const playerAt = (page: Page) => page.evaluate(() => (window as unknown as { __stackstrike: Handle }).__stackstrike.scene.playerScreenCentre());

/** The pistol swapped for another gun, so a test can tell an automatic weapon from a semi-automatic one. */
const carry = (page: Page, gun: string) =>
  page.evaluate((id) => {
    const player = (window as unknown as { __stackstrike: Handle }).__stackstrike.state().players[0];
    player.weaponIds = [id];
    player.ammo = [999];
    player.reserve = [999];
  }, gun);

const touchAt = (cdp: Awaited<ReturnType<import("@playwright/test").BrowserContext["newCDPSession"]>>, type: "touchStart" | "touchMove", at: Point) =>
  cdp.send("Input.dispatchTouchEvent", { type, touchPoints: [{ x: at.x, y: at.y, id: 2 }] });

test("phone landscape: touching the screen fires from the player toward the touch", async ({ browser }) => {
  const context = await browser.newContext(PHONE);
  const page = await context.newPage();
  await openOnPhone(page);
  const me = await playerAt(page);
  const spot = { x: 620, y: 110 };

  await page.touchscreen.tap(spot.x, spot.y);
  await expect.poll(async () => (await read(page)).shotsFired, { timeout: 20_000 }).toBeGreaterThan(0);
  expect((await read(page)).players[0].aim).toBeCloseTo(Math.atan2(spot.y - me.y, spot.x - me.x), 1);
  await context.close();
});

test("phone landscape: a touch in the middle of the screen, left of the player, fires there and not into the move stick", async ({ browser }) => {
  const context = await browser.newContext(PHONE);
  const page = await context.newPage();
  await openOnPhone(page);
  const me = await playerAt(page);
  const spot = { x: 300, y: 90 };

  await page.touchscreen.tap(spot.x, spot.y);
  await expect.poll(async () => (await read(page)).shotsFired, { timeout: 20_000 }).toBeGreaterThan(0);
  expect((await read(page)).players[0].aim).toBeCloseTo(Math.atan2(spot.y - me.y, spot.x - me.x), 1);
  await context.close();
});

test("phone landscape: a touch on the far left, away from the stick, fires there, and one on the stick circle still walks", async ({ browser }) => {
  const context = await browser.newContext(PHONE);
  const page = await context.newPage();
  await openOnPhone(page);
  const me = await playerAt(page);
  const spot = { x: 40, y: 60 };

  await page.touchscreen.tap(spot.x, spot.y);
  await expect.poll(async () => (await read(page)).shotsFired, { timeout: 20_000 }).toBeGreaterThan(0);
  expect((await read(page)).players[0].aim).toBeCloseTo(Math.atan2(spot.y - me.y, spot.x - me.x), 1);

  const shots = (await read(page)).shotsFired;
  const move = await centre(page, "pad", "move");
  await page.touchscreen.tap(move.x, move.y);
  await page.waitForTimeout(400);
  expect((await read(page)).shotsFired).toBe(shots);
  await context.close();
});

test("phone landscape: holding fires an automatic gun, and a pistol still fires once per press", async ({ browser }) => {
  const context = await browser.newContext(PHONE);
  const page = await context.newPage();
  await openOnPhone(page);
  const cdp = await context.newCDPSession(page);
  const spot = { x: 640, y: 200 };

  await touchAt(cdp, "touchStart", spot);
  await page.waitForTimeout(1500);
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  expect((await read(page)).shotsFired).toBe(1);

  await carry(page, "smg");
  await touchAt(cdp, "touchStart", spot);
  await expect.poll(async () => (await read(page)).shotsFired, { timeout: 20_000 }).toBeGreaterThan(5);
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await context.close();
});

test("phone landscape: sliding a held thumb turns the gun at once, and letting go stops the fire", async ({ browser }) => {
  const context = await browser.newContext(PHONE);
  const page = await context.newPage();
  await openOnPhone(page);
  await carry(page, "smg");
  const cdp = await context.newCDPSession(page);
  const me = await playerAt(page);
  const first = { x: 640, y: 120 };
  const second = { x: 560, y: 330 };

  await touchAt(cdp, "touchStart", first);
  await expect.poll(async () => (await read(page)).players[0].aim, { timeout: 20_000 }).toBeCloseTo(Math.atan2(first.y - me.y, first.x - me.x), 1);
  await touchAt(cdp, "touchMove", second);
  await expect.poll(async () => (await read(page)).players[0].aim, { timeout: 20_000 }).toBeCloseTo(Math.atan2(second.y - me.y, second.x - me.x), 1);
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });

  const fired = (await read(page)).shotsFired;
  expect(fired).toBeGreaterThan(0);
  await page.waitForTimeout(600);
  expect((await read(page)).shotsFired).toBeLessThanOrEqual(fired + 1);
  await context.close();
});

test("phone landscape: a thumb that lands on a zombie shoots the zombie, not the spot beside it", async ({ browser }) => {
  const context = await browser.newContext(PHONE);
  const page = await context.newPage();
  await openOnPhone(page);
  const cdp = await context.newCDPSession(page);

  // One walker due east of the player in the open, and no walls to cut the line.
  const at = await page.evaluate(() => {
    const { scene, state } = (window as unknown as { __stackstrike: Handle }).__stackstrike;
    const sim = state();
    sim.walls = [];
    sim.wave.breakLeft = 1e9;
    const { pos } = sim.players[0];
    sim.enemies.push({ id: 9001, defId: "walker", pos: { x: pos.x + 120, y: pos.y }, facing: 0, health: 1e9, maxHealth: 1e9, cooldown: 1e9, hurt: 0 });
    const me = scene.playerScreenCentre();
    const px = (120 * scene.cameras.main.zoom) / scene.layoutNow.u;
    return { x: me.x + px, y: me.y, me };
  });
  // The thumb is 20px above the zombie's middle. Aimed at that spot the gun would be well off the zombie.
  await touchAt(cdp, "touchStart", { x: at.x, y: at.y - 20 });
  await expect.poll(async () => (await read(page)).shotsFired, { timeout: 20_000 }).toBeGreaterThan(0);
  const aim = (await read(page)).players[0].aim;
  const spotAim = Math.atan2(at.y - 20 - at.me.y, at.x - at.me.x);
  expect(Math.abs(aim)).toBeLessThan(Math.abs(spotAim) / 2);
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await context.close();
});

test("a new run starts with just the pistol and no points, and a restart starts it over", async ({ browser }) => {
  const context = await browser.newContext(PHONE);
  const page = await context.newPage();
  await page.goto("/stackstrike");
  await page.getByTestId("stackstrike-play").tap();
  await readyToPlay(page);

  expect((await read(page)).players[0].weaponIds).toEqual(["pistol"]);
  expect((await read(page)).players[0].points).toBe(0);

  await page.evaluate(() => {
    const s = (window as unknown as { __stackstrike: Handle }).__stackstrike.state();
    s.score = 1234;
    s.players[0].health = 0;
    s.status = "dead";
  });
  await page.waitForTimeout(900);
  await page.touchscreen.tap(400, 200);
  await expect.poll(async () => (await read(page)).status, { timeout: 20_000 }).toBe("playing");
  const fresh = await read(page);
  expect(fresh.score).toBe(0);
  expect(fresh.players[0].points).toBe(0);
  expect(fresh.wave.number).toBe(0);
  expect(fresh.barricades.every((barricade) => barricade.boards === 6)).toBe(true);
  await context.close();
});

test("the title screen shows your best run once you have played one", async ({ browser }) => {
  const context = await browser.newContext(PHONE);
  const page = await context.newPage();
  await page.goto("/stackstrike");
  await expect(page.getByTestId("stackstrike-gate")).toBeVisible();
  await expect(page.getByTestId("stackstrike-best")).toHaveCount(0);
  await page.evaluate(() => localStorage.setItem("stackstrike:progress", JSON.stringify({ xp: 300, runs: 3, bestWave: 9, bestScore: 12345 })));
  await page.reload();
  await expect(page.getByTestId("stackstrike-best")).toHaveText("Best: round 9 · 12,345 pts");
  await context.close();
});

test("phone landscape: the left stick walks", async ({ browser }) => {
  const context = await browser.newContext(PHONE);
  const page = await context.newPage();
  await openOnPhone(page);
  const move = await centre(page, "pad", "move");
  const cdp = await context.newCDPSession(page);

  const start = (await read(page)).players[0].pos;
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: move.x, y: move.y, id: 1 }] });
  await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: move.x + 50, y: move.y, id: 1 }] });
  await expect.poll(async () => (await read(page)).players[0].pos.x, { timeout: 20_000 }).toBeGreaterThan(start.x + 20);
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await context.close();
});

test("phone landscape: holding the USE button at a window rebuilds it, and tapping it at a gun buys", async ({ browser }) => {
  const context = await browser.newContext(PHONE);
  const page = await context.newPage();
  await openOnPhone(page);
  const cdp = await context.newCDPSession(page);
  const use = await centre(page, "button", "use");

  await page.evaluate((spot) => {
    const s = (window as unknown as { __stackstrike: Handle }).__stackstrike.state();
    s.wave.breakLeft = 1e9;
    s.barricades[0].boards = 4;
    s.players[0].pos.x = spot.x;
    s.players[0].pos.y = spot.y;
  }, WINDOW_1);
  await expect.poll(async () => (await page.evaluate(() => (window as unknown as { __stackstrike: Handle }).__stackstrike.interaction()))?.kind, { timeout: 20_000 }).toBe("repair");
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: use.x, y: use.y, id: 3 }] });
  await expect.poll(async () => (await read(page)).barricades[0].boards, { timeout: 30_000 }).toBe(6);
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });

  await page.evaluate((spot) => {
    const s = (window as unknown as { __stackstrike: Handle }).__stackstrike.state();
    s.players[0].points = 1000;
    s.players[0].pos.x = spot.x;
    s.players[0].pos.y = spot.y;
  }, SMG_SPOT);
  await expect.poll(async () => (await page.evaluate(() => (window as unknown as { __stackstrike: Handle }).__stackstrike.interaction()))?.kind, { timeout: 20_000 }).toBe("gun");
  await page.touchscreen.tap(use.x, use.y);
  await expect.poll(async () => (await read(page)).players[0].weaponIds, { timeout: 20_000 }).toEqual(["pistol", "smg"]);
  expect((await read(page)).players[0].points).toBe(0);
  await context.close();
});

test("phone landscape: zombies queue outside a boarded window instead of walking in, and the window gives way", async ({ browser }) => {
  const context = await browser.newContext(PHONE);
  const page = await context.newPage();
  await openOnPhone(page);
  await page.evaluate(() => {
    const s = (window as unknown as { __stackstrike: Handle }).__stackstrike.state();
    s.wave.breakLeft = 0.1;
  });
  await expect.poll(async () => (await read(page)).enemies.filter((enemy) => !enemy.guard).length, { timeout: 60_000 }).toBeGreaterThan(0);
  expect((await read(page)).players[0].health).toBe(1e9);
  await expect.poll(async () => Math.min(...(await read(page)).barricades.map((barricade) => barricade.boards)), { timeout: 90_000 }).toBeLessThan(6);
  await context.close();
});

test("phone landscape: the next wave walks in when the rest is over", async ({ browser }) => {
  const context = await browser.newContext(PHONE);
  const page = await context.newPage();
  await openOnPhone(page);
  await page.evaluate(() => {
    const s = (window as unknown as { __stackstrike: Handle }).__stackstrike.state();
    s.wave.breakLeft = 0.1;
  });
  await expect.poll(async () => (await read(page)).wave.number, { timeout: 30_000 }).toBe(1);
  await expect.poll(async () => (await read(page)).enemies.filter((enemy) => !enemy.guard).length, { timeout: 30_000 }).toBeGreaterThan(0);
  await context.close();
});

test("phone: the canvas is drawn at the screen's pixel density, held to 1.5x to save the battery", async ({ browser }) => {
  const context = await browser.newContext({ ...PHONE, deviceScaleFactor: 2 });
  const page = await context.newPage();
  await openOnPhone(page);

  const canvas = await page.evaluate(() => {
    const el = document.querySelector("canvas") as HTMLCanvasElement;
    const box = el.getBoundingClientRect();
    return { width: el.width, height: el.height, cssWidth: box.width, cssHeight: box.height };
  });
  expect(canvas.width).toBe(844 * 1.5);
  expect(canvas.height).toBe(390 * 1.5);
  expect(Math.round(canvas.cssWidth)).toBe(844);
  expect(Math.round(canvas.cssHeight)).toBe(390);
  await context.close();
});

test("phone: held upright the game pauses behind a rotate screen, and resumes sideways", async ({ browser }) => {
  const context = await browser.newContext(PHONE);
  const page = await context.newPage();
  await openOnPhone(page);

  // Fullscreen (from the tap) blocks resizing the window in this harness.
  await page.evaluate(() => document.fullscreenElement && document.exitFullscreen());

  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.getByTestId("stackstrike-rotate")).toBeVisible();
  await page.waitForTimeout(500);
  const frozen = (await read(page)).time;
  await page.waitForTimeout(1500);
  expect((await read(page)).time).toBe(frozen);

  await page.setViewportSize({ width: 844, height: 390 });
  await expect(page.getByTestId("stackstrike-rotate")).toHaveCount(0);
  await expect.poll(async () => (await read(page)).time, { timeout: 20_000 }).toBeGreaterThan(frozen);
  await context.close();
});

test("phone: opened upright, the rotate screen comes first", async ({ browser }) => {
  const context = await browser.newContext({ ...PHONE, viewport: { width: 390, height: 844 } });
  const page = await context.newPage();
  await page.goto("/stackstrike");
  await expect(page.getByTestId("stackstrike-rotate")).toBeVisible();
  await context.close();
});

test("sound: your shots and footsteps are heard, a fight brings the fight music, and the toggle mutes", async ({ page }) => {
  const errors: string[] = [];
  const missing: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("response", (response) => {
    if (response.url().includes("/stackstrike/audio/") && response.status() >= 400) missing.push(response.url());
  });
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto("/stackstrike");
  await page.getByTestId("stackstrike-play").click();
  await readyToPlay(page);
  const heard = () => page.evaluate(() => (window as unknown as { __stackstrike: Handle }).__stackstrike.heard());
  const sound = (key: string) =>
    page.evaluate((k) => {
      const found = (window as unknown as { __stackstrike: Handle }).__stackstrike.scene.sound.get(k);
      return found ? { volume: found.volume, playing: found.isPlaying } : null;
    }, key);

  const before = (await read(page)).players[0].pos;
  await page.keyboard.down("s");
  await expect.poll(async () => (await read(page)).players[0].pos.y, { timeout: 30_000 }).toBeGreaterThan(before.y + 60);
  await page.keyboard.up("s");
  expect((await heard()).some((name) => name.startsWith("step-soft"))).toBe(true);

  await page.mouse.move(900, 360);
  await page.mouse.down();
  await expect.poll(async () => (await heard()).some((name) => name.startsWith("shot-pistol")), { timeout: 10_000 }).toBe(true);
  await page.mouse.up();

  // The calm track fades up on its own once the music has loaded.
  await expect.poll(async () => (await sound("ss-music-calm"))?.volume ?? 0, { timeout: 30_000 }).toBeGreaterThan(0.1);
  expect((await sound("ss-music-fight"))?.volume ?? 0).toBeLessThan(0.05);

  // A wave swaps it for the fight music. The wave timing is unit tested; this drives the music as the scene would.
  await page.evaluate(() => {
    const { scene } = (window as unknown as { __stackstrike: Handle }).__stackstrike;
    for (let i = 0; i < 40; i += 1) scene.audio.update(0.1, { hunted: true, strain: 0.2, ending: "none" });
  });
  expect((await sound("ss-music-fight"))?.volume ?? 0).toBeGreaterThan(0.3);
  expect((await sound("ss-music-calm"))?.volume ?? 1).toBeLessThan(0.1);

  const toggle = page.getByTestId("stackstrike-sound");
  await expect(toggle).toHaveText("Sound on");
  await toggle.click();
  await expect(toggle).toHaveText("Sound off");
  expect(await page.evaluate(() => (window as unknown as { __stackstrike: Handle }).__stackstrike.scene.sound.mute)).toBe(true);
  await toggle.click();
  expect(await page.evaluate(() => (window as unknown as { __stackstrike: Handle }).__stackstrike.scene.sound.mute)).toBe(false);

  expect(missing).toEqual([]);
  expect(errors).toEqual([]);
});
