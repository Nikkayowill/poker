import { expect, it } from "vitest";
import { servedSince } from "./lounge-served";

it("names what left the kitchen, and only that", () => {
  expect(servedSince({ bread: 6, cake: 2, meat_pie: 1 }, { bread: 2, meat_pie: 1 })).toBe("Served since you last looked: 4 Bread and 2 Cakes.");
  expect(servedSince({ bread: 2 }, { bread: 5 })).toBeNull();
  expect(servedSince({}, { bread: 5 })).toBeNull();
});
