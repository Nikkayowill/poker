import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { StackAcresDialogDock, type DockCard } from "@/components/arcade/stackacres/stackacres-dialog-dock";
import { TownChoices } from "@/components/arcade/stackacres-td/town-choices";

const card = (name: string, line = `${name} says hello.`): DockCard => ({ key: name, name, line });
const dock = (cards: DockCard[], waiting?: string) =>
  renderToStaticMarkup(
    createElement(StackAcresDialogDock, { cards }, waiting ? createElement("div", { className: "waiting" }, waiting) : null),
  );

describe("the dialog dock", () => {
  it("keeps only the two newest", () => {
    const html = dock([card("Mabel"), card("Gus"), card("Hank")]);
    expect(html).not.toContain("Mabel");
    expect(html).toContain("Gus");
    expect(html).toContain("Hank");
  });
});

describe("town choices", () => {
  it("closes when the person is gone", () => {
    const emit = vi.fn();
    const choices = new TownChoices(emit);
    choices.open("gus", () => null, [{ label: "Chat", onPick: () => {} }]);
    choices.update();
    expect(emit).toHaveBeenLastCalledWith(null);
  });
});
