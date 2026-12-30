import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GatePointers } from "@/components/arcade/stackacres-td/gate-pointers";

/** Just enough of a page for a pointer to be made, placed and removed. */
function fakePage() {
  const animations: { cancelled: boolean; cancel: () => void }[] = [];
  const element = () => {
    const el = {
      style: {} as Record<string, string>,
      dataset: {} as Record<string, string>,
      children: [] as unknown[],
      removed: false,
      offsetWidth: 40,
      offsetHeight: 20,
      setAttribute: () => {},
      append: (...kids: unknown[]) => { el.children.push(...kids); },
      appendChild: (kid: unknown) => { el.children.push(kid); },
      addEventListener: () => {},
      remove: () => { el.removed = true; },
      animate: () => {
        const animation = { cancelled: false, cancel: () => { animation.cancelled = true; } };
        animations.push(animation);
        return animation;
      },
    };
    return el;
  };
  const made: ReturnType<typeof element>[] = [];
  // `getElementById` is for the pointers' own lookups of other things on the page; there are none here.
  vi.stubGlobal("document", { getElementById: () => null, createElement: () => { const el = element(); made.push(el); return el; } });
  vi.stubGlobal("window", { localStorage: { getItem: () => null, setItem: () => {} } });
  const host = { clientWidth: 800, clientHeight: 400, appendChild: () => {} } as unknown as HTMLElement;
  return { host, animations, buttons: () => made.filter((el) => el.dataset.gatePointer !== undefined) };
}

const TOWN = { to: "city", label: "Town", at: { x: 900, y: 200 }, out: { x: 1, y: 0 } };

describe("the pointers to a map's ways out", () => {
  let page: ReturnType<typeof fakePage>;
  beforeEach(() => { page = fakePage(); });
  afterEach(() => { vi.unstubAllGlobals(); });

  const pointers = (still = false) => new GatePointers(page.host, (p) => p, () => {}, () => still);

  it("stop their arrow's endless nudge when they are taken away", () => {
    // The browser keeps the element of a running animation alive whether or not it is on the page. A pointer that was
    // removed with its nudge still running kept its tap handler, and through it the whole map and its pictures.
    const gates = pointers();
    gates.update([TOWN], true);
    expect(page.animations).toHaveLength(1);
    expect(page.animations[0].cancelled).toBe(false);
    gates.clear();
    expect(page.buttons()[0].removed).toBe(true);
    expect(page.animations[0].cancelled).toBe(true);
  });

  it("stop it when the way out has been used, and when the pointers are hidden", () => {
    const gates = pointers();
    gates.update([TOWN], true);
    gates.markSeen("city");
    expect(page.animations[0].cancelled).toBe(true);

    const more = pointers();
    more.update([{ ...TOWN, to: "empire" }], true);
    more.update([{ ...TOWN, to: "empire" }], false);
    expect(page.animations[1].cancelled).toBe(true);
  });

  it("start no animation for a player who asked for less motion", () => {
    const gates = pointers(true);
    gates.update([TOWN], true);
    expect(page.animations).toHaveLength(0);
    gates.clear();
    expect(page.buttons()[0].removed).toBe(true);
  });
});
