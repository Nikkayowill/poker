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
function cards(inventory: StackAcresInventory, machines: MachineView[] = []) {
  const html = renderToStaticMarkup(
    createElement(WorkshopModal, {
      spadeUpgrade: null,
      inventory,
      feed: 0,
      units: [],
      machines,
      goldBalance: 100_000,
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
});
