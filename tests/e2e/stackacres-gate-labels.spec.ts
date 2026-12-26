import { expect, test, type Page } from "./fixtures";
import { admitGuest, doorOf, openSave, standAt } from "./farm";

/**
 * The current Homestead labels: the Far Field and Deep Woods appear near their gates.
 * The Country Road replaced the direct Town Square gate and has no pointer label.
 */

const pill = (page: Page, to: string) => page.locator(`[data-gate-pointer="${to}"]`);

test("the gate labels show only near their gate", async ({ context, page }) => {
  await admitGuest(context);
  await openSave(page, { hour: 11 });

  // The middle of the field is a long way from both gates.
  await standAt(page, "homestead", { x: 496, y: 344 });
  await expect(pill(page, "city")).toHaveCount(0);
  await expect(pill(page, "empire")).toHaveCount(0);
  await expect(pill(page, "thicket")).toHaveCount(0);

  // The west bridge is the Country Road; the obsolete Town Square label stays absent.
  await standAt(page, "homestead", { x: 70, y: 604 });
  await expect(pill(page, "city")).toHaveCount(0);
  await expect(pill(page, "roadside")).toHaveCount(0);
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
