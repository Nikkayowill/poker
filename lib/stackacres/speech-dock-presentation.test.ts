import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { StackAcresDialogDock } from "@/components/arcade/stackacres/stackacres-dialog-dock";

describe("speech in the conversation dock", () => {
  it("reserves the full line while typing and keeps replies outside the tap-to-reveal area", () => {
    const line = "I left my coat at the market.\nDid you see it on the bench by the door? It had my keys in the pocket.";
    const labels = ["Which bench?", "What colour was it?", "I can check.", "See you"];
    const html = renderToStaticMarkup(createElement(StackAcresDialogDock, {
      cards: [{
        key: "ray", name: "Ray", who: "ray", line,
        choices: labels.map(label => ({ label, pick: vi.fn() })),
      }],
    }));

    expect(html).toContain('data-typing="true"');
    expect(html).toContain(`class="sr-only">${line}</span>`);
    expect(html).toContain(`class="sa-speech-unsaid">${line}</span>`);
    expect(html).toContain('</p></div><div class="sa-dock-choices">');
    expect(Array.from(html.matchAll(/class="sa-dock-choice">([^<]+)</g), match => match[1])).toEqual(labels);
  });

  it("shows a separate portrait for each speaker sharing the dock", () => {
    const html = renderToStaticMarkup(createElement(StackAcresDialogDock, {
      cards: [
        { key: "ivy", name: "Ivy", who: "ivy", line: "Over here." },
        { key: "gus", name: "Gus", who: "gus", line: "Got it." },
      ],
    }));

    expect(html.match(/class="sa-speech-face"/g)).toHaveLength(2);
    expect(html).toContain("/portraits/ivy-sheet.png");
    expect(html).toContain("/portraits/gus-sheet.png");
    expect(html).toContain('class="sa-speech-name">Gus</span>');
  });
});
