import { describe, expect, it } from "vitest";
import { botCardBackFor, cardBackArt, cosmeticById, DEFAULT_CARD_BACK } from "./catalog";
const houseArt = cosmeticById(DEFAULT_CARD_BACK)!.art!;

describe("cardBackArt", () => {
  it("falls back to the house deck rather than drawing nothing", () => {
    expect(cardBackArt(null)).toEqual(houseArt);
    expect(cardBackArt(undefined)).toEqual(houseArt);
    expect(cardBackArt("back-that-was-retired")).toEqual(houseArt);
    expect(cardBackArt("")).toEqual(houseArt);
    expect(cardBackArt("character4")).toEqual(houseArt);
  });
});

describe("botCardBackFor", () => {
  it("is stable for a given seat", () => {
    expect(botCardBackFor(3)).toBe(botCardBackFor(3));
  });
});
