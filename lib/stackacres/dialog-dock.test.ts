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
  it("shows nothing when no one is talking", () => {
    expect(dock([])).toBe("");
  });

  it("puts a second speaker's card beside the first", () => {
    const html = dock([card("Mabel"), card("Gus")]);
    expect(html.match(/class="sa-dock-card"/g)).toHaveLength(2);
    expect(html.indexOf("Mabel")).toBeLessThan(html.indexOf("Gus"));
  });

  it("keeps only the two newest", () => {
    const html = dock([card("Mabel"), card("Gus"), card("Hank")]);
    expect(html).not.toContain("Mabel");
    expect(html).toContain("Gus");
    expect(html).toContain("Hank");
  });

  it("gives a waiting dialog its place first", () => {
    const html = dock([card("Gus"), card("Hank")], "Ivy's card");
    expect(html).toContain("Ivy&#x27;s card");
    expect(html).toContain("Hank");
    expect(html).not.toContain("Gus");
  });

  it("puts what the farmer can say on the card", () => {
    const html = dock([{ ...card("Gus"), choices: [{ label: "Chat", pick: () => {} }, { label: "What's new?", pick: () => {} }] }]);
    expect(html).toContain(">Chat</button>");
    expect(html).toContain(">What&#x27;s new?</button>");
  });
});

describe("town choices", () => {
  it("tells the page when they open and close, once", () => {
    const emit = vi.fn();
    const choices = new TownChoices(emit);
    const pick = vi.fn();
    choices.open("gus", () => ({ x: 1, y: 1 }), [{ label: "Chat", onPick: pick }]);
    expect(choices.name).toBe("gus");
    expect(emit).toHaveBeenLastCalledWith({ name: "gus", choices: [{ label: "Chat", pick }] });
    choices.close();
    choices.close();
    expect(emit).toHaveBeenCalledTimes(2);
    expect(emit).toHaveBeenLastCalledWith(null);
    expect(choices.name).toBeNull();
  });

  it("closes when the person is gone", () => {
    const emit = vi.fn();
    const choices = new TownChoices(emit);
    choices.open("gus", () => null, [{ label: "Chat", onPick: () => {} }]);
    choices.update();
    expect(emit).toHaveBeenLastCalledWith(null);
  });
});
