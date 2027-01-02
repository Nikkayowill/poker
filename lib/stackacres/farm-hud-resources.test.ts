import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { FarmHudResources } from "@/components/arcade/stackacres/farm-hud-resources";

it.each([0, 10, 11, 50, 100])("keeps the meter and visible percentage in sync at %i energy", (energy) => {
  const html = renderToStaticMarkup(createElement(FarmHudResources, { energy, profile: null }));
  expect(html).toContain(`aria-valuenow="${energy}"`);
  expect(html).toContain(`<strong>${energy}%</strong>`);
  expect(html).toContain(`style="width:${energy}%"`);
  expect(html).toContain(`data-low="${energy <= 10}"`);
});

it("offers packed lunch only below 15% and when the bag can open", () => {
  const hud = (energy: number, onOpenLunch?: () => void) =>
    renderToStaticMarkup(createElement(FarmHudResources, { energy, profile: null, onOpenLunch }));
  expect(hud(14, () => {})).toContain("Open Lunch Bag");
  expect(hud(15, () => {})).not.toContain("Open Lunch Bag");
  expect(hud(0)).not.toContain("Open Lunch Bag");
});

it.each([
  [null, "—"],
  [{ goldBalance: 0, unlimitedGold: false }, "0"],
  [{ goldBalance: 1234567, unlimitedGold: false }, (1234567).toLocaleString()],
  [{ goldBalance: 0, unlimitedGold: true }, "∞"],
] as const)("preserves the wallet display for %j", (profile, expected) => {
  const html = renderToStaticMarkup(createElement(FarmHudResources, { energy: 100, profile }));
  expect(html).toContain('data-tour="sa-gold-balance"');
  expect(html).toContain(`<strong>${expected}</strong>`);
});
