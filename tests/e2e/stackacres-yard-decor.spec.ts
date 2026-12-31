import { expect, test, type Page } from "./fixtures";
import { admitGuest, openSave, standAt, tapSettledWorld } from "./farm";

const T = 16;
const square = (tx: number, ty: number) => ({ x: tx * T + T / 2, y: ty * T + T / 2 });
const bar = (page: Page) => page.locator(".sa-build-bar");
const putDown = (page: Page) => page.getByRole("button", { name: "Put it here" });
const pick = (page: Page, name: string) => page.locator(".sa-build-item").filter({ has: page.getByRole("heading", { name, exact: true }) }).getByRole("button").click();

test.use({ actionTimeout: 10_000 });

interface Scene {
  empireBuildings: { id: string; kind: string; tx: number; ty: number }[];
  buildGhost: { kind: string; tx: number; ty: number; ok: boolean } | null;
  isBlockedAt: (at: { x: number; y: number }) => boolean;
}
const scene = <T,>(page: Page, read: (scene: Scene) => T): Promise<T> =>
  page.evaluate(`(${read.toString()})(window.__stackacres.scene)`) as Promise<T>;
const standing = async (page: Page, kind: string) =>
  (await scene(page, (s) => s.empireBuildings.map(({ kind, tx, ty }) => ({ kind, tx, ty })))).filter((b) => b.kind === kind).map(({ tx, ty }) => [tx, ty]);

async function openTray(page: Page, tab: string) {
  await bar(page).getByRole("button", { name: "Add", exact: true }).click();
  await page.getByRole("tab", { name: tab }).click();
}

async function startArranging(page: Page) {
  await page.locator(".sa-kit-key").click({ delay: 600 });
  await page.getByRole("button", { name: "Bag", exact: true }).click();
  await page.getByRole("button", { name: /Build & arrange/ }).click();
}

for (const [device, viewport] of [["phone", { width: 844, height: 390 }], ["PC", { width: 1280, height: 720 }]] as const) {
  test(`trees and yard pieces go down in a row, move, store and stay on a ${device}`, async ({ context, page }) => {
    await page.setViewportSize(viewport);
    await admitGuest(context);
    await openSave(page, { hour: 10 });
    await standAt(page, "homestead", square(52, 14));
    await startArranging(page);

    await openTray(page, "Trees");
    await page.waitForTimeout(500);
    await page.screenshot({ path: `test-results/yard-${device}-tray.png` });
    await pick(page, "Apple tree");
    await tapSettledWorld(page, square(49, 12));
    await page.screenshot({ path: `test-results/yard-${device}-placing.png` });
    await putDown(page).click();
    // The next one is already in hand, beside the last.
    await expect.poll(() => scene(page, (s) => s.buildGhost)).toMatchObject({ kind: "apple-tree", tx: 50, ty: 12, ok: true });
    await putDown(page).click();
    await page.getByRole("button", { name: "Cancel" }).click();
    await expect.poll(() => standing(page, "apple-tree")).toEqual([[49, 12], [50, 12]]);
    expect(await scene(page, (s) => s.isBlockedAt({ x: 49 * 16 + 8, y: 12 * 16 + 8 }))).toBe(true);

    // A tap on the crown picks up the tree, though it only stands on the square under its trunk.
    await expect.poll(() => scene(page, (s) => s.empireBuildings.some((b) => b.id.startsWith("pending-")))).toBe(false);
    await tapSettledWorld(page, square(48, 10));
    await expect(bar(page)).toContainText("Walk or tap to aim.");
    await tapSettledWorld(page, square(56, 13));
    await putDown(page).click();
    await expect.poll(() => standing(page, "apple-tree")).toEqual([[56, 13], [50, 12]]);

    await openTray(page, "Comforts");
    await pick(page, "Picnic blanket");
    await tapSettledWorld(page, square(56, 13));
    await expect(bar(page)).toContainText("Something else is standing there.");
    await expect(putDown(page)).toBeDisabled();
    await page.screenshot({ path: `test-results/yard-${device}-refused.png` });
    await tapSettledWorld(page, square(53, 12));
    await putDown(page).click();
    await page.getByRole("button", { name: "Cancel" }).click();
    await expect.poll(() => standing(page, "picnic-blanket")).toEqual([[52, 11]]);
    expect(await scene(page, (s) => s.isBlockedAt({ x: 53 * 16 + 8, y: 12 * 16 + 8 }))).toBe(false);

    await tapSettledWorld(page, square(50, 12));
    await page.getByRole("button", { name: "Store" }).click();
    await expect.poll(() => standing(page, "apple-tree")).toEqual([[56, 13]]);
    await openTray(page, "Trees");
    await expect(page.locator(".sa-build-item").filter({ hasText: "Apple tree" }).first()).toContainText("One in storage");
    await page.getByRole("button", { name: "Close" }).click();
    await bar(page).getByRole("button", { name: "Done" }).click();

    await openSave(page, { hour: 10 });
    await standAt(page, "homestead", square(52, 14));
    await expect.poll(() => standing(page, "apple-tree")).toEqual([[56, 13]]);
    expect(await standing(page, "picnic-blanket")).toEqual([[52, 11]]);
    await page.screenshot({ path: `test-results/yard-${device}-after.png` });
  });
}

test("a row laid faster than the connection answers all goes down once, in place", async ({ context, page }) => {
  await page.setViewportSize({ width: 844, height: 390 });
  await admitGuest(context);
  await openSave(page, { hour: 10 });
  await standAt(page, "homestead", square(52, 14));
  await page.route("**/api/stackacres/actions", async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 700));
    await route.continue();
  });
  await startArranging(page);
  await openTray(page, "Trees");
  await pick(page, "Cypress");
  await tapSettledWorld(page, square(48, 12));
  for (let i = 0; i < 4; i++) await putDown(page).click();
  await page.getByRole("button", { name: "Cancel" }).click();
  const row = [[48, 12], [49, 12], [50, 12], [51, 12]];
  expect(await standing(page, "cypress")).toEqual(row);
  await expect.poll(() => scene(page, (s) => s.empireBuildings.filter((b) => !b.id.startsWith("pending-")).length), { timeout: 15_000 }).toBe(4);
  expect(await standing(page, "cypress")).toEqual(row);
});
