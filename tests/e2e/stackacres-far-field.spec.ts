import { expect, test, type Page } from "./fixtures";
import { pickWoodsAnimal } from "./hunting";
import { admitGuest, exitOf, openSave, standAt, tapSettledWorld } from "./farm";

const EAST_GATE = exitOf("homestead", "empire");
const GATE_Y = EAST_GATE.y + EAST_GATE.h / 2;
const WAY_BACK = exitOf("empire", "homestead").spawn;

interface TopdownHandle {
  scene: {
    clientPointFor: (x: number, y: number) => { x: number; y: number };
    placeFarmer: (area: string, at: { x: number; y: number }) => Promise<void>;
    setClock: (hour: number | null) => void;
    areaName: string;
    travelling: boolean;
    isSwinging(): boolean;
    nodeDrawn(tag: string): string | null;
    pos: { x: number; y: number };
    textures: { exists: (key: string) => boolean };
  };
}

type Handle = { __stackacres: TopdownHandle };

async function tapMap(page: Page, x: number, y: number) {
  const at = await page.evaluate((p) => (window as unknown as Handle).__stackacres.scene.clientPointFor(p.x, p.y), { x, y });
  await page.mouse.click(at.x, at.y);
}

async function arrived(page: Page, name: string) {
  const settled = () =>
    page.evaluate(() => {
      const { scene } = (window as unknown as Handle).__stackacres;
      return scene.travelling ? "" : scene.areaName;
    });
  await expect.poll(settled, { timeout: 10_000 }).toBe(name);
}

const farFieldLoaded = (page: Page) =>
  page.evaluate(() => (window as unknown as Handle).__stackacres.scene.textures.exists("ground:empire:0"));

test("the Homestead's east gate leads to the Far Field, and its west edge leads back", async ({ context, page }) => {
  await admitGuest(context);
  await openSave(page, { hour: 11 });
  expect(await farFieldLoaded(page)).toBe(false);

  await standAt(page, "homestead", { x: EAST_GATE.x - 42, y: GATE_Y });
  await tapMap(page, EAST_GATE.x + 4, GATE_Y);
  await arrived(page, "empire");
  await expect(page.locator(".sa-empire-hud")).toBeVisible();
  expect(await farFieldLoaded(page)).toBe(true);

  await tapMap(page, 4, 240);
  await arrived(page, "homestead");
  await expect(page.locator(".sa-empire-hud")).toBeHidden();
  const pos = await page.evaluate(() => ({ ...(window as unknown as Handle).__stackacres.scene.pos }));
  expect(Math.abs(pos.x - WAY_BACK.x)).toBeLessThan(32);
  expect(Math.abs(pos.y - WAY_BACK.y)).toBeLessThan(32);
  await standAt(page, "homestead", { x: 176, y: 480 });
  await expect.poll(() => farFieldLoaded(page)).toBe(false);
});

test("Deep Woods has wildlife before any weapon is raised and the gate stays open", async ({ context, page }) => {
  const attempts: string[] = [];
  page.on("request", (request) => {
    const body = request.postData();
    if (body?.includes('"start-hunt"')) attempts.push(body);
  });
  await admitGuest(context);
  await openSave(page, { hour: 11 });
  const entrance = exitOf("homestead", "thicket");
  const returnGate = exitOf("thicket", "homestead");
  const x = entrance.x + entrance.w / 2;
  await standAt(page, "homestead", { x, y: entrance.y + 40 });
  await tapSettledWorld(page, { x, y: entrance.y + entrance.h / 2 });
  await arrived(page, "thicket");

  const animal = await pickWoodsAnimal(page);
  await page.mouse.click(animal.x, animal.y);
  expect(attempts).toHaveLength(0);
  await expect(page.getByRole("button", { name: /Track game|Raise the|End aim/ })).toHaveCount(0);

  await standAt(page, "thicket", entrance.spawn);
  await tapSettledWorld(page, { x: returnGate.x + returnGate.w / 2, y: returnGate.y + returnGate.h / 2 });
  await arrived(page, "homestead");
  expect(attempts).toHaveLength(0);
});

test("the bridge is walkable and woodcutting and exploring never start a hunt", async ({ context, page }) => {
  const hunts: string[] = [];
  page.on("request", (request) => {
    if (request.postData()?.includes("start-hunt")) hunts.push(request.postData()!);
  });
  await admitGuest(context);
  const bow = await context.request.post("/api/stackacres/actions", { data: { action: "buy-hunting-weapon", weapon: "bow" } });
  expect(bow.ok(), await bow.text()).toBe(true);
  await openSave(page, { hour: 11 });
  await standAt(page, "empire", { x: 536, y: 296 });
  await tapMap(page, 696, 296);
  await expect.poll(() => page.evaluate(() => (window as unknown as Handle).__stackacres.scene.pos.x)).toBeGreaterThan(665);
  await page.getByRole("button", { name: "Field guide", exact: true }).click();
  await page.getByRole("checkbox", { name: /Easy aim/ }).check();
  await page.getByRole("button", { name: "Keep exploring" }).click();
  await standAt(page, "empire", { x: 168, y: 216 });
  for (const left of [2, 1, 0]) {
    await expect.poll(() => page.evaluate(() => (window as unknown as Handle).__stackacres.scene.isSwinging())).toBe(false);
    await tapSettledWorld(page, { x: 168, y: 184 });
    await expect.poll(async () => {
      const { woodNodes } = await (await page.request.get("/api/stackacres")).json();
      const node = woodNodes.find((n: { nodeId: string }) => n.nodeId === "far-10-11");
      return node.ready ? node.hitsRemaining : 0;
    }).toBe(left);
  }
  await expect.poll(() => page.evaluate(() => (window as unknown as Handle).__stackacres.scene.nodeDrawn("tree:far-10-11"))).toBe("spent");
  await expect(page.locator(".sa-empire-stat")).toHaveText(/[1-9]\d* wood/);
  expect(hunts).toHaveLength(0);
  await standAt(page, "thicket", exitOf("homestead", "thicket").spawn);
  const target = await pickWoodsAnimal(page);
  expect(hunts).toHaveLength(0);
  await page.mouse.click(target.x, target.y);
  await expect.poll(() => hunts.length).toBe(1);
  expect(JSON.parse(hunts[0])).toMatchObject({ action: "start-hunt", assist: true, encounter: { habitat: "warren" } });
});

test("a hunt the woods refuse says why", async ({ context, page }) => {
  await admitGuest(context);
  const bow = await context.request.post("/api/stackacres/actions", { data: { action: "buy-hunting-weapon", weapon: "bow" } });
  expect(bow.ok(), await bow.text()).toBe(true);
  await openSave(page, { hour: 11 });
  await standAt(page, "thicket", exitOf("homestead", "thicket").spawn);
  const { units, revision } = await (await page.request.get("/api/stackacres")).json();
  await page.route("**/api/stackacres/actions", (route) =>
    route.request().postData()?.includes("start-hunt")
      ? route.fulfill({ status: 409, json: { error: "The woods are still. Give it a moment.", round: { units, revision } } })
      : route.continue(),
  );
  const target = await pickWoodsAnimal(page);
  await page.mouse.click(target.x, target.y);
  await expect(page.getByText("The woods are still. Give it a moment.")).toBeVisible();
});
