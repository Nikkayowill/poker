import { describe, expect, it } from "vitest";
import { WARDROBE_CATALOGUE as catalogue } from "./catalogue";
import { itemsFor, normalizeLook } from "./look";
import { OPTIONAL_SLOTS, WARDROBE_SLOTS } from "./types";

describe("the generated wardrobe catalogue", () => {
  it("has well-formed items", () => {
    const ids = new Set<string>();
    for (const item of catalogue.items) {
      expect(ids.has(item.id), `duplicate ${item.id}`).toBe(false);
      ids.add(item.id);
      expect(WARDROBE_SLOTS, item.id).toContain(item.slot);
      expect(item.bodies.length, item.id).toBeGreaterThan(0);
      expect(item.price === null || (Number.isInteger(item.price) && item.price > 0), item.id).toBe(true);
      for (const colour of item.colours) expect(catalogue.colours[colour], `${item.id} uses ${colour}`).toBeDefined();
    }
  });

  it("offers every body something for each required slot, free", () => {
    for (const body of ["male", "female"] as const) {
      for (const slot of WARDROBE_SLOTS) {
        if (OPTIONAL_SLOTS.includes(slot)) continue;
        expect(itemsFor(catalogue, slot, body).some((item) => item.price === null), `${body} ${slot}`).toBe(true);
      }
    }
  });

  it("starts the farmer in a look that is free to wear", () => {
    expect(normalizeLook(catalogue.defaultLook, catalogue, new Set())).toEqual(catalogue.defaultLook);
  });

  it("gives every colour a swatch the editor can draw", () => {
    for (const [id, colour] of Object.entries(catalogue.colours)) expect(colour.swatch, id).toMatch(/^#[0-9a-f]{6}$/i);
  });
});
