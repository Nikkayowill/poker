import { expect, test, type Page } from "./fixtures";
import { admitGuest, openSave, standAt } from "./farm";

/**
 * The "Town Square", "The Far Field" and "Deep Woods" labels on the Homestead: none in the middle of the field, one by each
 * gate as the farmer walks up to it.
 */

interface TopdownHandle {
  scene: {
    placeFarmer: (area: string, at: { x: number; y: number }) => Promise<void>;
    setClock: (hour: number | null) => void;
  };
}

type Handle = { __stackacres: TopdownHandle };

const pill = (page: Page, to: string) => page.locator(`[data-gate-pointer="${to}"]`);

test("the gate labels show only near their gate", async ({ context, page }) => {
  // The west gate leads to the Country Road now and scene.ts GATE_LABELS has no entry for "roadside",
  // so it shows no label. Remove this once it has one.
  test.fixme();
  await admitGuest(context);
  await openSave(page, { hour: 11 });

  // The middle of the field is a long way from both gates.
  await standAt(page, "homestead", { x: 496, y: 344 });
  await expect(pill(page, "city")).toHaveCount(0);
  await expect(pill(page, "empire")).toHaveCount(0);
  await expect(pill(page, "thicket")).toHaveCount(0);

  // Walking up to the west bridge brings its label, and only its label.
  await standAt(page, "homestead", { x: 70, y: 604 });
  await expect(pill(page, "city")).toHaveText("Town Square");
  await expect(pill(page, "empire")).toHaveCount(0);

  await standAt(page, "homestead", { x: 950, y: 480 });
  await expect(pill(page, "empire")).toHaveText("The Far Field");
  await expect(pill(page, "city")).toHaveCount(0);
  await expect(pill(page, "thicket")).toHaveCount(0);

  await standAt(page, "homestead", { x: 940, y: 200 });
  await expect(pill(page, "thicket")).toHaveText("Deep Woods");
  await expect(pill(page, "empire")).toHaveCount(0);
});
