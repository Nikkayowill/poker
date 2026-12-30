"use client";

import { useState, type FormEvent } from "react";
import clsx from "clsx";
import { Pencil } from "lucide-react";
import { unitName } from "@/lib/stackacres/barn";
import {
  AT_THE_END, COAT_WORDS, KIND_WORDS, LIVES, NAME_MAX, STAGE_WORDS, TRAITS, TRAIT_MAX, TRAIT_WORDS,
  ageLabel, ageOf, animalNameFrom, betterChance, carriedCoat, coatOf, closeKin, isKeptAnimal, lifeSpan, matchProblem, pairingPrice, seasonName, seasonsLeft, soloProblem, stageOf,
  type HerdBook, type HerdRecord, type MatchWhen,
} from "@/lib/stackacres/bloodlines";
import type { StackAcresUnitSnapshot } from "@/lib/stackacres/units";
import { liveCareStreak } from "@/lib/stackacres/barn";
import {
  CONDITION_WORDS, FAIR_ENTRY_FEE, PLACE_WORDS, SIRE_WORDS, conditionOf, daysToNextCondition, fairProblem, fairSeasonOf, studById, studPrice, studProblem, visitingStud,
} from "@/lib/stackacres/stud-and-fair";

/**
 * One animal's page in the herd book: its name, how far through its life it is,
 * what runs in its blood, its family, and the match to be made in its season.
 *
 * It owns no rules. Whether two can be paired, and what it costs, comes from
 * lib/stackacres/bloodlines.ts, the same functions the server asks.
 */
export interface AnimalPageProps {
  unit: StackAcresUnitSnapshot;
  book: HerdBook;
  units: readonly StackAcresUnitSnapshot[];
  growDay: number;
  today: string;
  gold: number;
  busy: boolean;
  /** No free place in the pen for one of its kind, so a young one would have to wait. */
  penFull: boolean;
  onName: (unitId: string, name: string) => void;
  onPair: (unitId: string, withId: string) => void;
  onVisitStud: (unitId: string) => void;
  onEnterFair: (unitId: string) => void;
  onWelcome: (unitId: string) => void;
  onGoodbye: (unitId: string) => void;
  onBack: () => void;
}

export function AnimalPage({ unit, book, units, growDay, today, gold, busy, penFull, onName, onPair, onVisitStud, onEnterFair, onWelcome, onGoodbye, onBack }: AnimalPageProps) {
  const [naming, setNaming] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const record = book.animals.find((animal) => animal.unitId === unit.id);
  const name = unitName(unit);
  const kind = isKeptAnimal(unit.stock) ? unit.stock : null;
  // A rented one has a page only for its name. A young one already on the way still has to be met.
  const lives = kind !== null && record !== undefined && (unit.permanent || record.expecting !== null);

  return (
    <article className="sa-animal">
      <button type="button" className="sa-animal-back" onClick={onBack}>Back to everyone</button>
      <header className="sa-animal-head">
        {naming ? (
          <NameForm name={unit.life?.name ?? ""} placeholder={name} onDone={(next) => {
            setNaming(false);
            if (next !== null) onName(unit.id, next);
          }} />
        ) : (
          <h3>
            {name}
            <button type="button" className="sa-animal-rename" aria-label={`Rename ${name}`} onClick={() => setNaming(true)}>
              <Pencil size={15} aria-hidden="true" /> Rename
            </button>
          </h3>
        )}
      </header>
      {lives && record && (
        <>
          <Life record={record} days={book.days} />
          <Blood record={record} />
          <Show record={record} book={book} unit={unit} growDay={growDay} today={today} gold={gold} busy={busy} onEnter={() => onEnterFair(unit.id)} />
          <Family record={record} book={book} units={units} />
          <Match
            record={record} book={book} units={units} growDay={growDay} today={today} gold={gold} busy={busy} penFull={penFull}
            onPair={(withId) => onPair(unit.id, withId)} onVisitStud={() => onVisitStud(unit.id)} onWelcome={() => onWelcome(unit.id)}
          />
          {stageOf(record, book.days) === "resting" && (
            <section className="sa-animal-part">
              <p>{name} has worked a whole life and earned a rest. {AT_THE_END === "rest" ? "There's nothing to feed or collect." : ""} Stay together as long as you like.</p>
              {leaving ? (
                <div className="sa-animal-keys">
                  <button type="button" className="sa-cta" disabled={busy} onClick={() => onGoodbye(unit.id)}>Say goodbye to {name}</button>
                  <button type="button" className="sa-sheet-close" onClick={() => setLeaving(false)}>Not yet</button>
                </div>
              ) : (
                <button type="button" className="sa-sheet-close" onClick={() => setLeaving(true)}>Send {name} to Ray&apos;s high meadow</button>
              )}
              {leaving && <p>{name} goes to live out in the meadow and frees a place in the pen. This can&apos;t be undone. The herd book remembers {name}.</p>}
            </section>
          )}
        </>
      )}
      {!lives && <p className="sa-animal-part">Hogs, steers and rented animals go with their batch, so they have no page in the herd book. A name still sticks while they&apos;re here.</p>}
    </article>
  );
}

function NameForm({ name, placeholder, onDone }: { name: string; placeholder: string; onDone: (name: string | null) => void }) {
  const [text, setText] = useState(name);
  const good = animalNameFrom(text) !== null;
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (good) onDone(text);
  };
  return (
    <form className="sa-animal-name" onSubmit={submit}>
      <label>
        <span className="sa-sr">Name</span>
        <input
          value={text} placeholder={placeholder} maxLength={NAME_MAX} autoFocus autoComplete="off" enterKeyHint="done"
          onChange={(event) => setText(event.target.value)}
          onKeyDown={(event) => {
            // Nothing typed here is for the farm underneath, and Escape puts the name back rather than closing the sheet.
            event.stopPropagation();
            if (event.key === "Escape") onDone(null);
          }}
        />
      </label>
      <button type="submit" className="sa-cta" disabled={!good}>Save</button>
      {!good && <p role="alert">Use at least one letter or number.</p>}
    </form>
  );
}

function Life({ record, days }: { record: HerdRecord; days: number }) {
  if (!isKeptAnimal(record.stock)) return null;
  const stage = stageOf(record, days);
  const age = ageOf(record, days);
  const span = lifeSpan(record.stock, record.traits.hardy);
  const left = seasonsLeft(record, days);
  return (
    <section className="sa-animal-part">
      <p><strong>{STAGE_WORDS[stage]}.</strong> {ageLabel(age)}.</p>
      <div className={clsx("sa-animal-life", `is-${stage}`)} role="img" aria-label={`${Math.min(100, Math.round((age / span) * 100))}% through its life`}>
        <b style={{ width: `${Math.min(100, (age / span) * 100)}%` }} />
      </div>
      <p className="sa-animal-quiet">
        {stage === "young" && `Grown in ${LIVES[record.stock].growDays - age} farm days.`}
        {stage === "prime" && (left > 0 ? `About ${left} more ${seasonName(record.stock).toLowerCase()}${left === 1 ? "" : "s"} to have young in.` : "The last of its best days.")}
        {stage === "old" && "Gives one less in every batch now."}
        {" "}Only days you spend on the farm count.
      </p>
    </section>
  );
}

function Blood({ record }: { record: HerdRecord }) {
  const carried = carriedCoat(record.coat);
  return (
    <section className="sa-animal-part sa-animal-blood">
      {TRAITS.map((key) => (
        <div key={key} title={TRAIT_WORDS[key].does}>
          <span>{TRAIT_WORDS[key].name}</span>
          <i role="img" aria-label={`${record.traits[key]} of ${TRAIT_MAX}`}>
            {Array.from({ length: TRAIT_MAX }, (_, i) => <b key={i} className={i < record.traits[key] ? "is-on" : undefined} />)}
          </i>
          <small>{TRAIT_WORDS[key].does}</small>
        </div>
      ))}
      <div>
        <span>Coat</span>
        <em className={`sa-coat is-${coatOf(record.coat)}`}>{COAT_WORDS[coatOf(record.coat)]}</em>
        <small>{carried && record.young > 0 ? `Carries ${COAT_WORDS[carried].toLowerCase()}` : record.young > 0 ? "Breeds true" : "Its young will tell you what it carries"}</small>
      </div>
    </section>
  );
}

function Family({ record, book, units }: { record: HerdRecord; book: HerdBook; units: readonly StackAcresUnitSnapshot[] }) {
  const nameOf = nameIn(book, units);
  const parentsOf = (unitId: string) => [...book.animals, ...book.remembered].find((animal) => animal.unitId === unitId)?.parents ?? null;
  const young = [...book.animals, ...book.remembered].filter((animal) => animal.parents?.includes(record.unitId));
  if (!record.parents && record.young === 0) return null;
  const grandparents = (record.parents ?? []).flatMap((id) => parentsOf(id) ?? []);
  const rows: (readonly [string, readonly string[]])[] = [
    ["Grandparents", grandparents],
    ["Parents", record.parents ?? []],
    ["Young", young.map((animal) => animal.unitId)],
  ];
  return (
    <section className="sa-animal-part sa-animal-tree">
      <h4>Family{record.parents ? `, generation ${record.generation}` : ""}</h4>
      {rows.map(([label, ids]) => ids.length > 0 && (
        <div key={label}>
          <span>{label}</span>
          <ul>{ids.map((id, i) => <li key={`${id}:${i}`}>{nameOf(id)}</li>)}</ul>
        </div>
      ))}
      {record.young > young.length && <p className="sa-animal-quiet">{record.young} young in all.</p>}
    </section>
  );
}

function Show({ record, book, unit, growDay, today, gold, busy, onEnter }: {
  record: HerdRecord; book: HerdBook; unit: StackAcresUnitSnapshot; growDay: number; today: string; gold: number; busy: boolean; onEnter: () => void;
}) {
  if (!isKeptAnimal(record.stock) || !unit.permanent) return null;
  const streak = liveCareStreak({ caredOn: unit.caredOn ?? null, careStreak: unit.careStreak ?? 0, careBonus: 0 }, today);
  const next = daysToNextCondition(streak);
  const ribbons = book.ribbons?.filter((ribbon) => ribbon.unitId === record.unitId) ?? [];
  const problem = book.ribbons && fairProblem(record, book.ribbons, { days: book.days, growDay, rented: () => false, nameOf: () => unitName(unit) });
  const thisSeason = ribbons.find((ribbon) => ribbon.season === fairSeasonOf(growDay));
  return (
    <section className="sa-animal-part">
      <p><strong>{CONDITION_WORDS[conditionOf(streak)]}.</strong>{next !== null && ` ${next} more ${next === 1 ? "day" : "days"} of your time running to do better.`}</p>
      {ribbons.length > 0 && <p>{ribbons.map((ribbon) => PLACE_WORDS[ribbon.place]).join(", ")} at the farm fair.</p>}
      {book.ribbons && (problem ? !thisSeason && <p className="sa-animal-quiet">{problem}</p> : (
        <>
          <p className="sa-animal-quiet">The farm fair takes one of your {KIND_WORDS[record.stock].many.toLowerCase()} each season. Condition, blood and age are judged. The prize is a ribbon, not Gold.</p>
          <button type="button" className="sa-sheet-close" disabled={busy || gold < FAIR_ENTRY_FEE} onClick={onEnter}>Show at the fair, {FAIR_ENTRY_FEE} Gold</button>
        </>
      ))}
    </section>
  );
}

function Match({ record, book, units, growDay, today, gold, busy, penFull, onPair, onVisitStud, onWelcome }: {
  record: HerdRecord; book: HerdBook; units: readonly StackAcresUnitSnapshot[]; growDay: number; today: string; gold: number; busy: boolean; penFull: boolean;
  onPair: (withId: string) => void; onVisitStud: () => void; onWelcome: () => void;
}) {
  const [chosen, setChosen] = useState<string | null>(null);
  if (!isKeptAnimal(record.stock)) return null;
  const words = KIND_WORDS[record.stock];
  const nameOf = nameIn(book, units);
  const when: MatchWhen = {
    days: book.days, growDay, nameOf: (animal) => nameOf(animal.unitId),
    tended: (id) => units.find((unit) => unit.id === id)?.caredOn === today,
    rented: (id) => units.find((unit) => unit.id === id)?.permanent !== true,
  };
  if (record.expecting) {
    const left = record.expecting.dueOn - book.days;
    return (
      <section className="sa-animal-part">
        <h4>{left > 0 ? "Expecting" : `A ${words.young} is here!`}</h4>
        <p>With {nameOf(record.expecting.withId)}. {left > 0 ? `The ${words.young} comes in ${left} farm ${left === 1 ? "day" : "days"}.` : "It needs a place in the pen."}{penFull && " The pen is full, so make a space. Nothing is lost by waiting."}</p>
        {left <= 0 && <button type="button" className="sa-cta" disabled={busy} onClick={onWelcome}>Meet the {words.young}</button>}
      </section>
    );
  }
  const alone = soloProblem(record, when);
  const others = book.animals.filter((animal) => animal.stock === record.stock && animal.unitId !== record.unitId && !when.rented(animal.unitId));
  const price = pairingPrice(record.stock);
  const partner = others.find((animal) => animal.unitId === chosen);
  const stud = book.ribbons ? visitingStud(record.stock, growDay) : null;
  const noStud = stud ? studProblem(record, when) : null;
  const allKin = others.length > 0 && others.every((animal) => closeKin(record, animal));
  return (
    <section className="sa-animal-part">
      <h4>Have a {words.young}</h4>
      {alone ? <p>{alone}</p> : others.length === 0 ? <p>It takes two. Bring home another {words.one}{stud && !noStud ? `, or send for a ${SIRE_WORDS[record.stock]}` : ""}.</p> : (
        <>
          {allKin && <p>Everyone here is family to {nameOf(record.unitId)}. A new line needs an unrelated {words.one}.</p>}
          <ul className="sa-animal-matches">
            {others.map((animal) => {
              const problem = matchProblem(record, animal, when);
              return (
                <li key={animal.unitId}>
                  <button type="button" aria-pressed={chosen === animal.unitId} disabled={problem !== null} onClick={() => setChosen(animal.unitId)}>
                    <strong>{nameOf(animal.unitId)}</strong>
                    <span>{problem ?? TRAITS.map((key) => `${TRAIT_WORDS[key].name} ${animal.traits[key]}`).join(" · ")}</span>
                  </button>
                </li>
              );
            })}
          </ul>
          {partner && (
            <>
              {penFull && <p>The pen is full. The {words.young} will wait until you make a space.</p>}
              <p>Each trait follows one parent, with about a {Math.round(betterChance(record.traits, partner.traits, false) * 100)}% chance to come out better.</p>
              <button type="button" className="sa-cta" disabled={busy || gold < price} onClick={() => onPair(partner.unitId)}>
                Pair them, {price.toLocaleString()} Gold
              </button>
            </>
          )}
        </>
      )}
      {stud && !alone && !noStud && (
        <div className="sa-animal-stud">
          <p>{stud.name}, a {COAT_WORDS[coatOf(stud.coat)].toLowerCase()} {SIRE_WORDS[stud.stock]}, is doing the rounds this year. Unrelated to anyone, and gone again after his visit.</p>
          <p className="sa-animal-quiet">{TRAITS.map((key) => `${TRAIT_WORDS[key].name} ${stud.traits[key]}`).join(" · ")}</p>
          <button type="button" className="sa-sheet-close" disabled={busy || gold < studPrice(stud.stock)} onClick={onVisitStud}>
            Send for {stud.name}, {studPrice(stud.stock).toLocaleString()} Gold
          </button>
        </div>
      )}
      {stud && !alone && noStud && <p className="sa-animal-quiet">{noStud}</p>}
    </section>
  );
}

/** What anyone in the book is called, here or gone. */
function nameIn(book: HerdBook, units: readonly StackAcresUnitSnapshot[]): (unitId: string) => string {
  return (unitId) => {
    const unit = units.find((candidate) => candidate.id === unitId);
    if (unit) return unitName(unit);
    const stud = studById(unitId);
    if (stud) return `${stud.name} the visiting ${SIRE_WORDS[stud.stock]}`;
    return rememberedName(book, unitId) ?? "one long gone";
  };
}

function rememberedName(book: HerdBook, unitId: string): string | null {
  const gone = book.remembered.find((animal) => animal.unitId === unitId);
  return gone && isKeptAnimal(gone.stock) ? unitName({ id: gone.unitId, stock: gone.stock, life: { name: gone.name, idle: null, bonus: 0, grown: 1, coat: "plain" } }) : null;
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
