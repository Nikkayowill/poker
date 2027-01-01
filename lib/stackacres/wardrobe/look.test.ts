import { describe, expect, it } from "vitest";
import {
  normalizeLook,
  readWardrobe,
  wardrobeCosmeticId,
  withColour,
  withItem,
} from "./look";
import type { WardrobeCatalogue, WardrobeItem } from "./types";

const item = (id: string, slot: WardrobeItem["slot"], colours: string[], extra: Partial<WardrobeItem> = {}): WardrobeItem => ({
  id,
  slot,
  label: id,
  bodies: ["male", "female"],
  colours,
  price: null,
  ...extra,
});

const catalogue: WardrobeCatalogue = {
  version: 1,
  colours: {},
  items: [
    item("skin", "skin", ["light", "brown"]),
    item("eyes", "eyes", ["blue", "green"]),
    item("plain", "hair", ["blonde", "black"]),
    item("bob", "hair", ["blonde", "black"], { bodies: ["female"] }),
    item("bonnie", "hat", ["tan", "red"]),
    item("cavalier", "hat", ["red"], { price: 1500 }),
    item("dungarees", "outfit", ["forest", "red"]),
    item("vest", "outfit", ["brown"], { price: 900 }),
    item("gas-mask", "hat", [], { earned: true }),
  ],
  defaultLook: {
    body: "male",
    picks: {
      skin: { item: "skin", colour: "light" },
      eyes: { item: "eyes", colour: "blue" },
      hair: { item: "plain", colour: "blonde" },
      outfit: { item: "dungarees", colour: "forest" },
      hat: { item: "bonnie", colour: "tan" },
    },
  },
};
const look = catalogue.defaultLook;
const nobody = new Set<string>();

describe("normalizeLook", () => {
  it("refuses an item that does not exist, is in the wrong slot, or a colour it does not come in", () => {
    expect(normalizeLook({ ...look, picks: { ...look.picks, hat: { item: "crown", colour: "tan" } } }, catalogue, nobody)).toBeNull();
    expect(normalizeLook({ ...look, picks: { ...look.picks, hat: { item: "plain", colour: "blonde" } } }, catalogue, nobody)).toBeNull();
    expect(normalizeLook({ ...look, picks: { ...look.picks, hat: { item: "bonnie", colour: "purple" } } }, catalogue, nobody)).toBeNull();
  });

  it("lets only optional slots be empty", () => {
    expect(normalizeLook({ ...look, picks: { ...look.picks, hat: { item: null, colour: null } } }, catalogue, nobody)).not.toBeNull();
    expect(normalizeLook({ ...look, picks: { ...look.picks, outfit: { item: null, colour: null } } }, catalogue, nobody)).toBeNull();
  });

  it("keeps a body to what is drawn for it", () => {
    const bob = { ...look, picks: { ...look.picks, hair: { item: "bob", colour: "black" } } };
    expect(normalizeLook(bob, catalogue, nobody)).toBeNull();
    expect(normalizeLook({ ...bob, body: "female" }, catalogue, nobody)).not.toBeNull();
  });

  it("only saves a paid item that is owned, but lets anyone try it on", () => {
    const hat = { ...look, picks: { ...look.picks, hat: { item: "cavalier", colour: "red" } } };
    expect(normalizeLook(hat, catalogue, nobody)).toBeNull();
    expect(normalizeLook(hat, catalogue, new Set([wardrobeCosmeticId("cavalier")]))).not.toBeNull();
    expect(normalizeLook(hat, catalogue, null)).not.toBeNull();
  });

  it("reads a look saved before a slot existed as having none in it", () => {
    const older = { skin: look.picks.skin, eyes: look.picks.eyes, hair: look.picks.hair, outfit: look.picks.outfit };
    expect(normalizeLook({ body: "male", picks: older }, catalogue, nobody)).toEqual({ ...look, picks: { ...look.picks, hat: { item: null, colour: null } } });
    const noOutfit = { skin: look.picks.skin, eyes: look.picks.eyes, hair: look.picks.hair, hat: look.picks.hat };
    expect(normalizeLook({ body: "male", picks: noOutfit }, catalogue, nobody)).toBeNull();
  });

  it("refuses junk", () => {
    expect(normalizeLook(null, catalogue, nobody)).toBeNull();
    expect(normalizeLook({ body: "robot", picks: look.picks }, catalogue, nobody)).toBeNull();
    expect(normalizeLook({ body: "male" }, catalogue, nobody)).toBeNull();
  });
});

describe("editing a look", () => {
  it("keeps the colour when the new item comes in it, else takes the item's first", () => {
    const red = withColour(look, "outfit", "red");
    expect(withItem(red, "hat", catalogue.items.find((i) => i.id === "bonnie")!).picks.hat.colour).toBe("tan");
    expect(withItem(withColour(look, "hat", "red"), "hat", catalogue.items.find((i) => i.id === "cavalier")!).picks.hat).toEqual({ item: "cavalier", colour: "red" });
  });
});

describe("readWardrobe", () => {
  it("drops what the catalogue no longer has, without losing the rest", () => {
    const stale = { ...look, picks: { ...look.picks, hat: { item: "gone", colour: "tan" } } };
    const state = readWardrobe({ look: stale, outfits: [look, stale] }, catalogue, nobody);
    expect(state.look).toEqual(look);
    expect(state.outfits).toEqual([look, null, null, null]);
  });
});

describe("earned pieces belong to the save that earned them", () => {
  const mine = { ...look, picks: { ...look.picks, hair: { item: "plain", colour: "black" }, outfit: { item: "vest", colour: "brown" }, hat: { item: "gas-mask", colour: null } } };
  const earnedHere = new Set([wardrobeCosmeticId("vest"), wardrobeCosmeticId("gas-mask")]);

  it("wears them on the save that earned them", () => {
    expect(readWardrobe({ look: mine, outfits: [mine] }, catalogue, earnedHere).look).toEqual(mine);
  });

  it("on another save swaps out only those pieces and keeps the rest of the farmer", () => {
    const state = readWardrobe({ look: mine, outfits: [mine] }, catalogue, nobody);
    expect(state.look.picks.outfit).toEqual(look.picks.outfit);
    expect(state.look.picks.hat).toEqual(look.picks.hat);
    expect(state.look.picks.hair).toEqual({ item: "plain", colour: "black" });
    expect(state.outfits[0]).toEqual(state.look);
    expect(normalizeLook(state.look, catalogue, nobody)).toEqual(state.look);
  });

  it("read as stored keeps them, so saving on another save never strips them", () => {
    expect(readWardrobe({ look: mine }, catalogue, null).look).toEqual(mine);
  });
});

describe("the shipped skin tones", () => {
  it("runs from fair to dark, and every tone has a layer to draw", async () => {
    const { WARDROBE_CATALOGUE } = await import("./catalogue");
    const { toLpcLook, LPC_CATALOGUE } = await import("./lpc/convert");
    const tones = WARDROBE_CATALOGUE.items.find((entry) => entry.id === "skin")!.colours;
    expect(tones).toEqual(expect.arrayContaining(["skin-fair", "skin-deep", "skin-brown", "skin-dark"]));
    for (const tone of tones) {
      const look = withColour(WARDROBE_CATALOGUE.defaultLook, "skin", tone);
      const mapped = toLpcLook(look).picks.skin.colour;
      expect(mapped && LPC_CATALOGUE.colours[mapped]).toBeTruthy();
      expect(WARDROBE_CATALOGUE.colours[tone]?.swatch).toMatch(/^#/);
    }
  });
});
