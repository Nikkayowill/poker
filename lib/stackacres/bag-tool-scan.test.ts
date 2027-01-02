import { createElement, type ComponentProps } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { StackAcresBag } from "@/components/arcade/stackacres/stackacres-bag";
import { SPRINKLER_DEFS, SPRINKLER_KINDS } from "./sprinklers";

const noop = () => undefined;

function bag(overrides: Partial<ComponentProps<typeof StackAcresBag>> = {}) {
  return renderToStaticMarkup(createElement(StackAcresBag, {
    held: "sprinkler", sprinklerKind: "stone", nearWater: true, baitOn: true,
    baitHeld: 3, canBuild: true, onHomestead: true, onOpenBuild: noop, onSetUpFire: noop,
    onPickFence: noop, onPickSprinkler: noop, onPickPath: noop, onPickGear: noop,
    onToggleBait: noop, onClose: noop, ...overrides,
  }));
}

describe("Bag tool selection", () => {
  it("shows free fire setup on the Homestead and keeps packed food usable away at zero energy", () => {
    const lunch = { meals: ["bread" as const], inventory: {}, busy: false, energy: 0, ask: noop };
    expect(bag({ lunch })).toContain("Set up campfire");
    const away = bag({ lunch, onHomestead: false, canBuild: false });
    expect(away).not.toContain("Set up campfire");
    const meal = away.match(/<button[^>]*>Eat 1 Bread/)?.[0];
    expect(meal).toContain("data-packed-meal");
    expect(meal).not.toContain("disabled");
  });

  it("shows each sprinkler's reach and materials while keeping bait separate from the held tool", () => {
    const html = bag();
    const buttons = html.match(/<button.*?<\/button>/g) ?? [];
    const held = buttons.filter((button) => button.includes('aria-pressed="true"'));
    expect(held).toHaveLength(1);
    expect(held[0]).toContain(SPRINKLER_DEFS.stone.label);
    expect(buttons.find((button) => button.includes('role="switch"'))).toContain('aria-checked="true"');
    for (const kind of SPRINKLER_KINDS) {
      const def = SPRINKLER_DEFS[kind];
      const row = buttons.find((button) => button.includes(def.label));
      expect(row).toContain(`${def.pattern.length} beds · ${def.wood} Wood`);
      if (def.stone) expect(row).toContain(`${def.stone} Stone`);
    }
  });

  it("shows depleted bait as off even when the preference is on", () => {
    const html = bag({ baitHeld: 0 });
    expect(html).toMatch(/role="switch"[^>]*aria-checked="false"[^>]*disabled/);
    expect(html).toContain("Radish bait ×0");
  });

  it("keeps the build menu available away from the Homestead without offering local tools", () => {
    const html = bag({ onHomestead: false, nearWater: false });
    expect(html).toContain("Build &amp; arrange");
    expect(html).not.toMatch(/Sprinkler|Fence|Paths and floors|Radish bait|Cast net/);
  });
});
