import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { AnimalPage } from "@/components/arcade/stackacres/animal-page";
import { Ribbons } from "@/components/arcade/stackacres/herd-book-lists";
import type { HerdBook, HerdRecord } from "./bloodlines";
import type { Ribbon } from "./stud-and-fair";
import type { StackAcresUnitSnapshot } from "./units";

const sheep = (unitId: string, name: string, bornOn = -20): HerdRecord => ({
  unitId, stock: "pig", name, bornOn, traits: { giving: 1, hardy: 0, gentle: 0 }, coat: "pp", parents: null,
  generation: 1, expecting: null, bredYear: null, young: 0, batches: 0,
});
const ribbon = (unitId: string, name: string, season: number, place = 1): Ribbon => ({ season, stock: "pig", unitId, name, place });
const book = (animals: HerdRecord[], ribbons: Ribbon[], remembered: HerdBook["remembered"] = []): HerdBook =>
  ({ days: 1, animals, remembered, ribbons, coats: null });

/** The first animal's page on farm day 24: season 1, four days before the next fair. */
function page(of: HerdBook, gold = 1_000, pen: Parameters<typeof AnimalPage>[0]["pen"] = null): string {
  const units = of.animals.map((animal) => ({
    id: animal.unitId, stock: "pig", permanent: true, life: { name: animal.name, idle: null, bonus: 0, grown: 1, coat: "plain" },
  }) as unknown as StackAcresUnitSnapshot);
  const none = () => {};
  return renderToStaticMarkup(createElement(AnimalPage, {
    unit: units[0], book: of, units, growDay: 24, today: "2026-12-31", gold, busy: false, pen,
    onName: none, onPair: none, onVisitStud: none, onEnterFair: none, onWelcome: none, onGoodbye: none, onMakeRoom: none, onBack: none,
  }));
}

describe("the farm fair on an animal's page", () => {
  it("offers a grown one its place, and a young one the reason it has none", () => {
    expect(page(book([sheep("a", "Ada")], []))).toContain("Show at the fair, 150 Gold");
    const young = page(book([sheep("a", "Ada", 0)], []));
    expect(young).toContain("Ada is still growing up.");
    expect(young).not.toContain("Show at the fair");
  });

  it("tells this season's ribbon from an earlier one", () => {
    const entered = page(book([sheep("a", "Ada")], [ribbon("a", "Ada", 1, 2), ribbon("a", "Ada", 0, 3)]));
    expect(entered).toContain("Second prize at this season&#x27;s farm fair.");
    expect(entered).toContain("The next fair is in 4 farm days.");
    expect(entered).toContain("Third prize at an earlier fair.");
    expect(entered).not.toContain("Show at the fair");
    const free = page(book([sheep("a", "Ada")], [ribbon("a", "Ada", 0, 3)]));
    expect(free).not.toContain("this season&#x27;s farm fair");
    expect(free).toContain("Show at the fair");
  });

  it("names the one already entered as it is called now", () => {
    const of = book([sheep("a", "Ada"), sheep("b", "Moss")], [ribbon("b", "Old Name", 1)]);
    expect(page(of)).toContain("Moss has already stood for your sheep this season.");
    expect(renderToStaticMarkup(createElement(Ribbons, { book: of, growDay: 24 }))).toContain("Moss the sheep, first prize");
  });

  it("keeps the ribbon's own name for a winner the book has dropped", () => {
    expect(page(book([sheep("a", "Ada")], [ribbon("z", "Bramble", 1)]))).toContain("Bramble has already stood");
  });

  it("says how much Gold is missing, and nothing when there is enough", () => {
    expect(page(book([sheep("a", "Ada")], []), 149)).toContain("Need 1 more Gold.");
    expect(page(book([sheep("a", "Ada")], []), 150)).not.toContain("more Gold.");
  });

  it("does not let a full pen close the fair", () => {
    expect(page(book([sheep("a", "Ada")], []), 1_000, { buy: null, others: [] } as never)).toContain("Show at the fair");
  });
});
