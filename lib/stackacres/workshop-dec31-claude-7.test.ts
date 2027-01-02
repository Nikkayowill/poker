import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { WorkshopModal } from "@/components/arcade/stackacres/WorkshopModal";
import type { StackAcresInventory } from "./inventory";
import type { MachineView } from "./optimistic-actions";

const ok = async () => ({ ok: true }) as const;

function machine(kind: MachineView["kind"], extra: Partial<MachineView> = {}): MachineView {
  return {
    id: kind,
    kind,
    status: "idle",
    startedAt: null,
    readyAt: null,
    recipeId: null,
    unitsProcessing: 0,
    done: false,
    progress: null,
    autoFeedsLeft: null,
    canStart: false,
    ...extra,
  };
}

/** Each machine card's words, by its heading. */
function cards(inventory: StackAcresInventory, machines: MachineView[] = [], goldBalance = 100_000) {
  const html = renderToStaticMarkup(
    createElement(WorkshopModal, {
      spadeUpgrade: null,
      inventory,
      feed: 0,
      units: [],
      machines,
      goldBalance,
      unlimitedGold: false,
      isPending: () => false,
      onPlaceMachine: ok,
      onProcess: ok,
      onWork: ok,
      axe: 1,
      forestry: 1,
      fitness: 1,
      onUpgradeAxe: ok,
      greenhouse: null,
      onRaiseGreenhouse: null,
      onClose: () => {},
    }),
  );
  return (name: string) => {
    const card = html.split("<article").find((part) => part.includes(`<h3>${name}</h3>`));
    expect(card, name).toBeDefined();
    // React escapes "<" in text, so the words are every other piece between angle brackets.
    return `<article${card!.split("</article>")[0]}`.split(/[<>]/).filter((_, i) => i % 2 === 0).join("");
  };
}

describe("Workshop: what is actually in the way", () => {
  it("does not count ingredients against a machine that is not built", () => {
    const card = cards({ wood: 100 });
    for (const name of ["Feed Grinder", "Cream Separator", "Loom"]) expect(card(name)).not.toContain("(have");
    expect(card("Cream Separator")).toContain("3 Milk");
  });

  it("still names the one missing ingredient on an owned machine", () => {
    const card = cards({ milk: 2 }, [machine("dairy")]);
    expect(card("Cream Separator")).toContain("(have 2)");
    expect(card("Cream Separator")).toContain("Need 1 more Milk");
    expect(card("Cream Separator")).toContain("Get it from your cows.");
  });

  it("writes large counts with separators", () => {
    expect(cards({ wool: 4_000 }, [machine("loom")])("Loom")).toContain("(have 4,000)");
  });

  it("offers both hand-ground recipes with single and capped loads and no timer", () => {
    const grinder = cards({ wheat: 99, corn: 40 }, [machine("mill")])("Feed Grinder");
    expect(grinder).toContain("Grind · 1 Flour");
    expect(grinder).toContain("Max · 20 Flour");
    expect(grinder).toContain("Grind · 4 Cattle Feed");
    expect(grinder).toContain("Max · 80 Cattle Feed");
    expect(grinder).not.toMatch(/takes|by itself|[0-9]:[0-9]/);
  });

  it("names what an occupied Feed Grinder is making", () => {
    const busy = machine("mill", {
      status: "working",
      recipeId: "cattle_feed",
      unitsProcessing: 2,
      startedAt: new Date(Date.now()).toISOString(),
      readyAt: new Date(Date.now() + 60_000).toISOString(),
    });
    expect(cards({ wheat: 9 }, [busy])("Feed Grinder")).toMatch(/Making 2 Cattle Feed/);
  });

  it("keeps the words in a status pill apart", () => {
    const at = (ms: number) => new Date(Date.now() + ms).toISOString();
    const flour = { status: "working", recipeId: "flour", unitsProcessing: 2 } as const;
    const busy = machine("mill", { ...flour, startedAt: at(0), readyAt: at(60_000) });
    const done = machine("mill", { ...flour, startedAt: at(-60_000), readyAt: at(-20_000) });
    expect(cards({}, [busy])("Feed Grinder")).toMatch(/Making 2 Flour ·\u00a0\d:\d\d/);
    expect(cards({}, [done])("Feed Grinder")).toContain("2 Flour\u00a0ready");
  });

  it("says where Corn comes from when it is the missing ingredient", () => {
    expect(cards({ wheat: 9 }, [machine("mill")])("Feed Grinder")).toMatch(/Need 1 more Corn.*Cora sells Corn seed/);
  });

  it("says when the machine's limit, not the stock, sets the batch", () => {
    const loom = [machine("loom")];
    expect(cards({ wool: 4_000 }, loom)("Loom")).toContain("Weave 50 Cloth · most at once");
    expect(cards({ wool: 200 }, loom)("Loom")).not.toContain("most at once");
    expect(cards({ wool: 40 }, loom)("Loom")).not.toContain("most at once");
  });

  it("shows the Gold held beside an axe that costs more", () => {
    expect(cards({}, [], 900)("Old Axe")).toContain("Buy · 1,500 Gold (have 900)");
    expect(cards({}, [], 1_500)("Old Axe")).not.toContain("(have");
  });
});
