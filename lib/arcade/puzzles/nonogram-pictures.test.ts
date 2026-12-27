import { describe, expect, it } from "vitest";
import { ALL_NONOGRAM_PICTURES } from "./nonogram-pictures";
import { isNoGuessNonogram } from "./nonogram";
import { NONOGRAM_TRANSFORMS, transformNonogramCells } from "./nonogram-deal";

/** A drawing that needs a guess is a coin flip on real Gold. If a new one fails, thicken its one-square runs. */
describe("the picture library", () => {
  it.each(ALL_NONOGRAM_PICTURES.map((p) => [`${p.size}x${p.size} ${p.name}`, p] as const))(
    "%s is square and the right length",
    (_label, picture) => {
      expect(picture.cells).toHaveLength(picture.size * picture.size);
      expect([...picture.cells].every((cell) => cell === "#" || cell === ".")).toBe(true);
    },
  );

  it.each(ALL_NONOGRAM_PICTURES.map((p) => [`${p.size}x${p.size} ${p.name}`, p] as const))(
    "%s can be finished by line logic alone, whichever way it is turned",
    (_label, picture) => {
      for (let transform = 0; transform < NONOGRAM_TRANSFORMS; transform += 1) {
        const cells = transformNonogramCells(picture.cells, picture.size, transform).join("");
        expect(isNoGuessNonogram(cells, picture.size)).toBe(true);
      }
    },
  );
});
