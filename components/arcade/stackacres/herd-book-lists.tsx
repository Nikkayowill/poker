"use client";

/** What the herd book keeps of the whole farm, at the foot of the Animals sheet, and the names it gives everyone. */

import clsx from "clsx";
import { unitName } from "@/lib/stackacres/barn";
import { COAT_WORDS, KIND_WORDS, coatsShown, isKeptAnimal, type HerdBook } from "@/lib/stackacres/bloodlines";
import { PLACE_WORDS, fairName, SIRE_WORDS, studById } from "@/lib/stackacres/stud-and-fair";
import type { StackAcresUnitSnapshot } from "@/lib/stackacres/units";

/** What anyone in the book is called, here or gone. */
export function nameIn(book: HerdBook, units: readonly StackAcresUnitSnapshot[]): (unitId: string) => string {
  return (unitId) => {
    const unit = units.find((candidate) => candidate.id === unitId);
    if (unit) return unitName(unit);
    const stud = studById(unitId);
    if (stud) return `${stud.name} the visiting ${SIRE_WORDS[stud.stock]}`;
    return rememberedName(book, unitId) ?? "one long gone";
  };
}

/**
 * Whether one in a family has gone from the farm, so takes no place in a pen. The visiting sire never lived here and
 * his name says so, and one the book has dropped is already "one long gone".
 */
export function goneFrom(book: HerdBook, units: readonly StackAcresUnitSnapshot[]): (unitId: string) => boolean {
  return (unitId) => !units.some((unit) => unit.id === unitId) && book.remembered.some((animal) => animal.unitId === unitId);
}

/** What the book itself calls one, or null for one it has dropped. */
function bookName(animal: { readonly unitId: string; readonly stock: string; readonly name: string | null } | undefined): string | null {
  return animal && isKeptAnimal(animal.stock) ? unitName({ id: animal.unitId, stock: animal.stock, life: { name: animal.name, idle: null, bonus: 0, grown: 1, coat: "plain" } }) : null;
}

function rememberedName(book: HerdBook, unitId: string): string | null {
  return bookName(book.remembered.find((animal) => animal.unitId === unitId));
}

/** The ribbons under the names their winners go by now. A ribbon is written with the name of the day, and names change. */
export function ribbonsByName(book: HerdBook): HerdBook["ribbons"] {
  return book.ribbons?.map((ribbon) => ({
    ...ribbon,
    name: bookName(book.animals.find((animal) => animal.unitId === ribbon.unitId)) ?? rememberedName(book, ribbon.unitId) ?? ribbon.name,
  })) ?? null;
}

/** Everyone who has gone, at the foot of the list. */
export function Remembered({ book }: { book: HerdBook }) {
  if (book.remembered.length === 0) return null;
  return (
    <details className="sa-animal-gone">
      <summary>Remembered ({book.remembered.length})</summary>
      <ul>
        {book.remembered.map((animal) => (
          <li key={animal.unitId}>
            <strong>{rememberedName(book, animal.unitId)}</strong>, {isKeptAnimal(animal.stock) ? KIND_WORDS[animal.stock].one : ""}, {animal.years === 1 ? "1 farm year" : `${animal.years} farm years`}
            {animal.young > 0 && `, ${animal.young} young`}
            {(book.ribbons?.filter((ribbon) => ribbon.unitId === animal.unitId) ?? []).map((ribbon) => `, ${PLACE_WORDS[ribbon.place].toLowerCase()}`).join("")}
          </li>
        ))}
      </ul>
    </details>
  );
}

/** Every ribbon the book still holds, newest fair first. */
export function Ribbons({ book, growDay }: { book: HerdBook; growDay: number }) {
  const ribbons = ribbonsByName(book);
  if (!ribbons?.length) return null;
  const fairs = [...new Set(ribbons.map((ribbon) => ribbon.season))].sort((a, b) => b - a);
  return (
    <details className="sa-animal-gone">
      <summary>Farm fair ribbons ({ribbons.length})</summary>
      <ul>
        {fairs.map((season) => (
          <li key={season}>
            <strong>{fairName(season, growDay)}</strong>:{" "}
            {ribbons.filter((ribbon) => ribbon.season === season).map((ribbon) => `${ribbon.name} the ${isKeptAnimal(ribbon.stock) ? KIND_WORDS[ribbon.stock].one : "animal"}, ${PLACE_WORDS[ribbon.place].toLowerCase()}`).join("; ")}
          </li>
        ))}
      </ul>
    </details>
  );
}

/** The coats bred here, kind by kind, and who is known to carry one still missing. */
export function CoatsShown({ book, units }: { book: HerdBook; units: readonly StackAcresUnitSnapshot[] }) {
  const rows = coatsShown(book);
  if (!rows) return null;
  const all = rows.flatMap((row) => row.coats);
  // A farm that has never kept one has nothing to show yet. One whose animals have all gone still does.
  if (!all.some((one) => one.seen)) return null;
  const nameOf = nameIn(book, units);
  return (
    <details className="sa-animal-gone sa-coats">
      <summary>Coats seen here ({all.filter((one) => one.seen).length} of {all.length})</summary>
      {rows.map((row) => (
        <div key={row.stock}>
          <strong>{KIND_WORDS[row.stock].many}</strong>
          <ul>
            {row.coats.map(({ coat, seen }) => (
              <li key={coat} className={clsx("sa-coat", seen ? `is-${coat}` : "is-unseen")}>
                {COAT_WORDS[coat]}{!seen && <span className="sa-sr"> not seen yet</span>}
              </li>
            ))}
          </ul>
          {row.carriers.map(({ unitId, coat }) => <p key={unitId}>{nameOf(unitId)} carries {COAT_WORDS[coat].toLowerCase()}. It shows only when both parents pass it on.</p>)}
        </div>
      ))}
    </details>
  );
}
