import { expect, test, type Page } from "./fixtures";
import { admitGuest, openSave } from "./farm";

interface Handle {
  scene: {
    clientPointFor: (x: number, y: number) => { x: number; y: number };
    placeFarmer: (area: string, at: { x: number; y: number }) => void;
    isBlockedAt: (at: { x: number; y: number }) => boolean;
    landObstaclePoint: (id: string) => { x: number; y: number } | null;
  };
}

test.use({ viewport: { width: 932, height: 430 } });

type SceneMethod = keyof Handle["scene"];
type SceneResult<M extends SceneMethod> = ReturnType<Handle["scene"][M]>;

function sceneCall<M extends SceneMethod>(page: Page, method: M, ...args: Parameters<Handle["scene"][M]>): Promise<SceneResult<M>> {
  return page.evaluate(
    ([name, list]) => {
      const target = (window as unknown as { __stackacres: { scene: Record<string, (...a: unknown[]) => unknown> } }).__stackacres.scene;
      return target[name as string](...(list as unknown[]));
    },
    [method, args] as const,
  ) as Promise<SceneResult<M>>;
}

async function swingUntilDown(page: Page, id: string): Promise<void> {
  for (let swing = 1; swing < 6 && (await sceneCall(page, "landObstaclePoint", id)) !== null; swing += 1) {
    await page.waitForTimeout(700);
    const at = await sceneCall(page, "landObstaclePoint", id);
    if (!at) break;
    const point = await sceneCall(page, "clientPointFor", at.x, at.y);
    await page.mouse.click(point.x, point.y);
  }
  await expect.poll(() => sceneCall(page, "landObstaclePoint", id), { timeout: 10_000 }).toBeNull();
}

const CROP_FIELD_IDS = Array.from({ length: 80 }, (_, i) => `cropfields-${String(i + 1).padStart(2, "0")}`);

test("the Crop Fields start overgrown, and a swing clears a square", async ({ context, page }) => {
  await admitGuest(context);
  await openSave(page);

  let target: { id: string; at: { x: number; y: number } } | null = null;
  for (const id of CROP_FIELD_IDS) {
    const at = await sceneCall(page, "landObstaclePoint", id);
    if (at) {
      target = { id, at };
      break;
    }
  }
  if (!target) throw new Error("nothing is standing in the Crop Fields");
  expect(await sceneCall(page, "isBlockedAt", target.at)).toBe(true);

  await sceneCall(page, "placeFarmer", "homestead", { x: target.at.x, y: target.at.y + 40 });
  await page.waitForTimeout(600);
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}/fields.png` });
  const point = await sceneCall(page, "clientPointFor", target.at.x, target.at.y);
  await page.mouse.click(point.x, point.y);

  await swingUntilDown(page, target.id);
  expect(await sceneCall(page, "isBlockedAt", target.at)).toBe(false);
});

test("Ray's Kitchen Garden starts with weeds the player can clear", async ({ context, page }) => {
  await admitGuest(context);
  await openSave(page);

  const id = "garden-weed-3";
  const at = await sceneCall(page, "landObstaclePoint", id);
  expect(at).not.toBeNull();
  if (!at) return;
  expect(await sceneCall(page, "isBlockedAt", at)).toBe(true);
  await sceneCall(page, "placeFarmer", "homestead", { x: at.x, y: at.y + 16 });
  await swingUntilDown(page, id);
  expect(await sceneCall(page, "isBlockedAt", at)).toBe(false);
});
