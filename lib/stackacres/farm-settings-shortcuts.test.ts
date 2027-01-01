import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { StackAcresMenuSettings } from "@/components/arcade/stackacres/stackacres-menu-settings";

function settings(soundEnabled: boolean) {
  return renderToStaticMarkup(createElement(StackAcresMenuSettings, {
    soundEnabled, musicOn: !soundEnabled, onToggleSound: () => {}, onToggleMusic: () => {},
  }));
}

it("exposes independent sound and music states under stable button names", () => {
  for (const sound of [true, false]) {
    const html = settings(sound);
    expect(html).toContain(`aria-label="Sound effects" aria-pressed="${sound}"`);
    expect(html).toContain(`aria-label="Farm music" aria-pressed="${!sound}"`);
  }
});

it("keeps the desktop shortcut destinations available without opening another panel", () => {
  const html = settings(true);
  const nav = html.match(/<nav.*?<\/nav>/)?.[0];
  expect(nav).toContain(">Keyboard</button>");
  expect(nav).toContain(">Controller</button>");
  expect(nav).not.toContain("Touch");
  expect(html).toContain('class="sa-keyboard-settings"');
  expect(html).toContain('class="sa-controls-help" aria-label="Controller"');
  expect(html).toContain("Move up: W");
  expect(html).toContain("Confirm button:");
});
