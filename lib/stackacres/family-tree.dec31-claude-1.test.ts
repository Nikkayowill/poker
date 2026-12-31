import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { HerdBook, HerdRecord } from "./bloodlines";
import type { StackAcresUnitSnapshot } from "./units";
import { AnimalPage } from "@/components/arcade/stackacres/animal-page";

const sheep = (unitId: string, name: string, parents: HerdRecord["parents"] = null): HerdRecord => ({
  unitId, stock: "pig", name, bornOn: -20, traits: { giving: 1, hardy: 0, gentle: 0 }, coat: "pp", parents,
  generation: parents ? 2 : 1, expecting: null, bredYear: null, young: 0, batches: 0,
});
const here = (unitId: string, name: string) =>
  ({ id: unitId, stock: "pig", permanent: true, life: { name, idle: null, bonus: 0, grown: 1, coat: "plain" } }) as unknown as StackAcresUnitSnapshot;
const left = (unitId: string, name: string, parents: HerdRecord["parents"] = null): HerdBook["remembered"][number] =>
  ({ unitId, stock: "pig", name, years: 1, young: 1, generation: 1, parents });

/** The family tree of one sheep, as `Parents: A | B`, one line a row. */
function family(subject: HerdRecord, animals: HerdRecord[], remembered: HerdBook["remembered"]): string[] {
  const units = [subject, ...animals].map((animal) => here(animal.unitId, animal.name!));
  const book: HerdBook = { days: 1, animals: [subject, ...animals], remembered, ribbons: null, coats: null };
  const none = () => {};
  const html = renderToStaticMarkup(createElement(AnimalPage, {
    unit: units[0], book, units, growDay: 0, today: "2026-12-31", gold: 0, busy: false, pen: null,
    onName: none, onPair: none, onVisitStud: none, onEnterFair: none, onWelcome: none, onGoodbye: none, onMakeRoom: none, onBack: none,
  }));
  const tree = html.match(/<section class="sa-animal-part sa-animal-tree">.*?<\/section>/)?.[0] ?? "";
  return [...tree.matchAll(/<span>(.*?)<\/span><ul>(.*?)<\/ul>/g)].map(([, label, list]) =>
    `${label}: ${[...list.matchAll(/<li>([^<]*)(?:<small>([^<]*)<\/small>)?<\/li>/g)].map(([, name, gone = ""]) => name + gone).join(" | ")}`);
}

describe("the family tree", () => {
  it("marks a relative who has left, and leaves a renamed one at home unmarked", () => {
    const lamb = sheep("lamb", "Pip", ["mum", "dad"]);
    expect(family(lamb, [sheep("mum", "Wwwwwwwwwwwwwwww")], [left("dad", "Bramble")]))
      .toEqual(["Parents: Wwwwwwwwwwwwwwww | Bramble · left the farm"]);
  });

  it("marks grandparents and young who have left", () => {
    const ewe = sheep("ewe", "Fern", ["mum", "dad"]);
    const rows = family({ ...ewe, young: 2 }, [sheep("mum", "Ada", ["gran", "gramps"]), sheep("kid", "Moss", ["ewe", "ram"])],
      [left("dad", "Bramble"), left("gran", "Nan"), left("kid2", "Clover", ["ewe", "ram"])]);
    expect(rows).toEqual([
      "Grandparents: Nan · left the farm | one long gone",
      "Parents: Ada | Bramble · left the farm",
      "Young: Moss | Clover · left the farm",
    ]);
  });

  it("does not mark an ancestor the book has dropped, or the visiting sire", () => {
    const rows = family(sheep("lamb", "Pip", ["dropped", "00000000-57d0-4000-8000-000000000001"]), [], []);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatch(/^Parents: one long gone \| \w+ the visiting ram$/);
  });
});
