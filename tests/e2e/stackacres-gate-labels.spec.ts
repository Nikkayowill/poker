import { expect, test, type Page } from "./fixtures";
import { admitGuest, doorOf, openSave, standAt } from "./farm";

const pill = (page: Page, to: string) => page.locator(`[data-gate-pointer="${to}"]`);

test("the gate labels show only near their gate", async ({ context, page }) => {
  await admitGuest(context);
  await openSave(page, { hour: 11 });

  await standAt(page, "homestead", { x: 496, y: 344 });
  await expect(pill(page, "city")).toHaveCount(0);
  await expect(pill(page, "empire")).toHaveCount(0);
  await expect(pill(page, "thicket")).toHaveCount(0);

  await standAt(page, "homestead", { x: 70, y: 604 });
  await expect(pill(page, "city")).toHaveCount(0);
  await expect(pill(page, "roadside")).toHaveText("Country Road");
  await expect(pill(page, "empire")).toHaveCount(0);

  const east = doorOf("homestead", "empire");
  await standAt(page, "homestead", { x: east.x - 64, y: east.y + 44 });
  await expect(pill(page, "empire")).toHaveText("The Far Field");
  await expect(pill(page, "city")).toHaveCount(0);
  await expect(pill(page, "thicket")).toHaveCount(0);

  const north = doorOf("homestead", "thicket");
  await standAt(page, "homestead", { x: north.x, y: north.y + 80 });
  await expect(pill(page, "thicket")).toHaveText("Deep Woods");
  await expect(pill(page, "empire")).toHaveCount(0);
});

test("a gate the farmer has been through stops pointing itself out", async ({ context, page }) => {
  await admitGuest(context);
  await openSave(page, { hour: 11 });
  const west = { x: 70, y: 604 };
  await standAt(page, "homestead", west);
  await expect(pill(page, "roadside")).toHaveText("Country Road");
  await pill(page, "roadside").click();
  await expect.poll(() => page.evaluate(() => (window as unknown as { __stackacres: { scene: { areaName: string } } }).__stackacres.scene.areaName), { timeout: 20_000 }).toBe("roadside");
  await standAt(page, "homestead", west);
  await expect(pill(page, "roadside")).toHaveCount(0);
});
