"use client";

import { useState, type FormEvent } from "react";
import clsx from "clsx";
import { Pencil } from "lucide-react";
import { liveCareStreak, unitName } from "@/lib/stackacres/barn";
import {
  AT_THE_END, FARM_YEAR, COAT_WORDS, KIND_WORDS, LIVES, NAME_MAX, STAGE_WORDS, TRAITS, TRAIT_MAX, TRAIT_WORDS,
  ageLabel, ageOf, animalNameFrom, WORSE_PERCENT, betterChance, pairingTermsLine, coatOf, closeKin, isKeptAnimal, knownToCarry, lifeBatches, matchProblem, pairingPrice, seasonName, primeBatchesLeft, soloProblem, stageOf, yearOf,
  type HerdBook, type HerdRecord, type MatchWhen,
} from "@/lib/stackacres/bloodlines";
import type { StackAcresStock } from "@/lib/stackacres/catalogue";
import type { FullPen } from "@/lib/stackacres/pen-room";
import type { StackAcresUnitSnapshot } from "@/lib/stackacres/units";
import {
  CONDITION_WORDS, FAIR_ENTRY_FEE, PLACE_WORDS, SIRE_WORDS, conditionOf, daysToNextCondition, fairAdvice, fairMarks, fairPlace, fairProblem, fairSeasonOf, studPrice, studProblem, visitingStud,
} from "@/lib/stackacres/stud-and-fair";
import { goneFrom, nameIn, ribbonsByName } from "./herd-book-lists";
import { PayKey } from "./shop-parts";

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
  /** Null while the pen has a free place for one of its kind. Otherwise what could be done about it. */
  pen: FullPen | null;
  onName: (unitId: string, name: string) => void;
  onPair: (unitId: string, withId: string) => void;
  onVisitStud: (unitId: string) => void;
  onEnterFair: (unitId: string) => void;
  onWelcome: (unitId: string) => void;
  onGoodbye: (unitId: string) => void;
  onMakeRoom: (stock: StackAcresStock) => void;
  onBack: () => void;
}

export function AnimalPage({ unit, book, units, growDay, today, gold, busy, pen, onName, onPair, onVisitStud, onEnterFair, onWelcome, onGoodbye, onMakeRoom, onBack }: AnimalPageProps) {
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
            record={record} book={book} units={units} growDay={growDay} today={today} gold={gold} busy={busy} pen={pen}
            onPair={(withId) => onPair(unit.id, withId)} onVisitStud={() => onVisitStud(unit.id)} onWelcome={() => onWelcome(unit.id)}
            onMakeRoom={() => onMakeRoom(unit.stock)}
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
              {leaving && record.expecting && kind && <p><strong>The {KIND_WORDS[kind].young} {name} is having would be lost.</strong> Meet the {KIND_WORDS[kind].young} first to keep it.</p>}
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
  const whole = lifeBatches(record.stock, record.traits.hardy);
  const left = primeBatchesLeft(record);
  // Growing up fills the bar once, and the working life fills it again.
  const share = stage === "young" ? age / LIVES[record.stock].growDays : Math.min(1, record.batches / whole);
  return (
    <section className="sa-animal-part">
      <p><strong>{STAGE_WORDS[stage]}.</strong> {ageLabel(age)}.</p>
      <div className={clsx("sa-animal-life", `is-${stage}`)} role="img" aria-label={stage === "young" ? `${Math.round(share * 100)}% grown` : `${record.batches} of ${whole} batches given`}>
        <b style={{ width: `${share * 100}%` }} />
      </div>
      <p className="sa-animal-quiet">
        {stage === "young" && `Grown in ${LIVES[record.stock].growDays - age} farm days.`}
        {stage === "young" && " Only days you spend on the farm count."}
        {stage !== "young" && `Has given ${record.batches} of ${whole} batches. `}
        {stage === "prime" && `It can have young, in ${seasonName(record.stock).toLowerCase()}, for ${left} more.`}
        {stage === "old" && `One less in every batch now, and rests after ${whole - record.batches} more.`}
      </p>
    </section>
  );
}

function Blood({ record }: { record: HerdRecord }) {
  const carried = knownToCarry(record);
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
        <small>{carried ? `Carries ${COAT_WORDS[carried].toLowerCase()}` : record.young > 0 ? "Breeds true" : "Its young will tell you what it carries"}</small>
      </div>
    </section>
  );
}

function Family({ record, book, units }: { record: HerdRecord; book: HerdBook; units: readonly StackAcresUnitSnapshot[] }) {
  const nameOf = nameIn(book, units);
  const hasGone = goneFrom(book, units);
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
          <ul>{ids.map((id, i) => <li key={`${id}:${i}`}>{nameOf(id)}{hasGone(id) && <small> · left the farm</small>}</li>)}</ul>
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
  const all = ribbonsByName(book);
  const problem = all && fairProblem(record, all, { days: book.days, growDay, rented: () => false, nameOf: () => unitName(unit) });
  const marks = fairMarks(record, book.days, streak);
  const season = fairSeasonOf(growDay);
  const own = all?.filter((ribbon) => ribbon.unitId === record.unitId) ?? [];
  const thisSeason = own.find((ribbon) => ribbon.season === season);
  const before = own.filter((ribbon) => ribbon !== thisSeason);
  const nextFair = (season + 1) * (FARM_YEAR / 4) - growDay;
  return (
    <section className="sa-animal-part">
      <p><strong>{CONDITION_WORDS[conditionOf(streak)]}.</strong>{next !== null && ` Tend it ${next} more real ${next === 1 ? "day" : "days"} running to do better.`}</p>
      {thisSeason && <p><strong>{PLACE_WORDS[thisSeason.place]} at this season&apos;s farm fair.</strong> The next fair is in {nextFair} farm {nextFair === 1 ? "day" : "days"}.</p>}
      {before.length > 0 && <p>{before.map((ribbon) => PLACE_WORDS[ribbon.place]).join(", ")} at {before.length === 1 ? "an earlier fair" : "earlier fairs"}.</p>}
      {all && (problem ? !thisSeason && <p className="sa-animal-quiet">{problem}</p> : (
        <>
          <p className="sa-animal-quiet">The farm fair takes one of your {KIND_WORDS[record.stock].many.toLowerCase()} each season. The prize is a ribbon, not Gold.</p>
          <p>
            <strong>{PLACE_WORDS[fairPlace(marks.care.got + marks.blood.got + marks.age.got)]} as it stands.</strong>
            {" "}Care {marks.care.got} of {marks.care.of}, blood {marks.blood.got} of {marks.blood.of}, age {marks.age.got} of {marks.age.of}. {fairAdvice(marks)}
          </p>
          <button type="button" className="sa-sheet-close" disabled={busy || gold < FAIR_ENTRY_FEE} onClick={onEnter}>Show at the fair, {FAIR_ENTRY_FEE} Gold</button>
          <ShortOf price={FAIR_ENTRY_FEE} gold={gold} />
        </>
      ))}
    </section>
  );
}

/** Why a price can't be paid yet. The greyed key alone doesn't say. */
function ShortOf({ price, gold }: { price: number; gold: number }) {
  return gold < price ? <p className="sa-animal-quiet">Need {(price - gold).toLocaleString()} more Gold.</p> : null;
}

function MakeRoom({ pen, young, one, gold, busy, onMakeRoom }: { pen: FullPen; young: string; one: string; gold: number; busy: boolean; onMakeRoom: () => void }) {
  const { buy, others } = pen;
  const wood = buy && buy.timber.need > 0 ? ` and ${buy.timber.need} Wood (you have ${buy.timber.have})` : "";
  return (
    <div className="sa-animal-room">
      <p>The pen is full. The {young} will wait, and nothing is lost by waiting.{others.length > 0 && ` ${others.join(" ")}`}</p>
      {buy && <ShortOf price={buy.cost} gold={gold} />}
      {buy && (
        <PayKey quiet price={buy.cost} disabled={gold < buy.cost || buy.timber.have < buy.timber.need} busy={busy}
          tap={`Make room for one more ${one}, ${buy.cost.toLocaleString()} Gold${wood}`}
          swipe={`Swipe to make room for one more ${one}, ${buy.cost.toLocaleString()}${wood}`} onPay={onMakeRoom} />
      )}
    </div>
  );
}

function Match({ record, book, units, growDay, today, gold, busy, pen, onPair, onVisitStud, onWelcome, onMakeRoom }: {
  record: HerdRecord; book: HerdBook; units: readonly StackAcresUnitSnapshot[]; growDay: number; today: string; gold: number; busy: boolean; pen: FullPen | null;
  onPair: (withId: string) => void; onVisitStud: () => void; onWelcome: () => void; onMakeRoom: () => void;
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
  // The other parent of one still to come has nothing on its own record but the year, which reads as a birth.
  const onTheWay = (one: HerdRecord) => {
    const carrier = one.bredYear === yearOf(growDay) && stageOf(one, book.days) === "prime" && book.animals.find((animal) => animal.expecting?.withId === one.unitId);
    return carrier ? `${nameOf(one.unitId)} has a ${words.young} on the way with ${nameOf(carrier.unitId)}.` : null;
  };
  if (record.expecting) {
    const left = record.expecting.dueOn - book.days;
    return (
      <section className="sa-animal-part">
        <h4>{left > 0 ? "Expecting" : `A ${words.young} is here!`}</h4>
        <p>With {nameOf(record.expecting.withId)}{goneFrom(book, units)(record.expecting.withId) && ", who has left the farm"}. {left > 0 ? `The ${words.young} comes in ${left} farm ${left === 1 ? "day" : "days"}.` : pen ? "" : "There's a place ready in the pen."}</p>
        {pen && <MakeRoom pen={pen} young={words.young} one={words.one} gold={gold} busy={busy} onMakeRoom={onMakeRoom} />}
        {left <= 0 && <button type="button" className="sa-cta" disabled={busy || pen !== null} onClick={onWelcome}>Meet the {words.young}</button>}
      </section>
    );
  }
  const alone = soloProblem(record, when);
  const others = book.animals.filter((animal) => animal.stock === record.stock && animal.unitId !== record.unitId && !when.rented(animal.unitId));
  const price = pairingPrice(record.stock);
  // One picked and then no longer free, say after midnight, can't be paid for.
  const partner = others.find((animal) => animal.unitId === chosen && matchProblem(record, animal, when) === null);
  const stud = book.ribbons ? visitingStud(record.stock, growDay) : null;
  const noStud = stud ? studProblem(record, when) : null;
  const allKin = others.length > 0 && others.every((animal) => closeKin(record, animal));
  return (
    <section className="sa-animal-part">
      <h4>Have a {words.young}</h4>
      {alone ? <p>{onTheWay(record) ?? alone}</p> : others.length === 0 ? <p>It takes two. Bring home another {words.one}{stud && !noStud ? `, or send for a ${SIRE_WORDS[record.stock]}` : ""}.</p> : (
        <>
          {allKin && <p>Everyone here is family to {nameOf(record.unitId)}. A new line needs an unrelated {words.one}.</p>}
          <ul className="sa-animal-matches">
            {others.map((animal) => {
              const refused = matchProblem(record, animal, when);
              const problem = refused && !closeKin(record, animal) ? onTheWay(animal) ?? refused : refused;
              return (
                <li key={animal.unitId}>
                  <button type="button" aria-pressed={partner?.unitId === animal.unitId} disabled={problem !== null} onClick={() => setChosen(animal.unitId)}>
                    <strong>{nameOf(animal.unitId)}</strong>
                    <span>{problem ?? TRAITS.map((key) => `${TRAIT_WORDS[key].name} ${animal.traits[key]}`).join(" · ")}</span>
                  </button>
                </li>
              );
            })}
          </ul>
          {partner && (
            <>
              {pen && <MakeRoom pen={pen} young={words.young} one={words.one} gold={gold} busy={busy} onMakeRoom={onMakeRoom} />}
              <p>Each trait follows one parent, with about a {Math.round(betterChance(record.traits, partner.traits, false) * 100)}% chance to come out better and {WORSE_PERCENT}% to come out worse. {pairingTermsLine(record.stock)}</p>
              <ShortOf price={price} gold={gold} />
              <PayKey price={price} disabled={gold < price} busy={busy} tap={`Pair them, ${price.toLocaleString()} Gold`}
                swipe={`Swipe to pair them for ${price.toLocaleString()}`} onPay={() => onPair(partner.unitId)} />
            </>
          )}
        </>
      )}
      {stud && !alone && !noStud && (
        <div className="sa-animal-stud">
          <p>{stud.name}, a {COAT_WORDS[coatOf(stud.coat)].toLowerCase()} {SIRE_WORDS[stud.stock]}, is doing the rounds this year. Unrelated to anyone, and gone again after his visit.</p>
          <p className="sa-animal-quiet">{TRAITS.map((key) => `${TRAIT_WORDS[key].name} ${stud.traits[key]}`).join(" · ")}</p>
          <p className="sa-animal-quiet">Each trait follows one parent, with about a {Math.round(betterChance(record.traits, stud.traits, false) * 100)}% chance to come out better and {WORSE_PERCENT}% to come out worse. {pairingTermsLine(record.stock)}</p>
          <ShortOf price={studPrice(stud.stock)} gold={gold} />
          <PayKey quiet price={studPrice(stud.stock)} disabled={gold < studPrice(stud.stock)} busy={busy}
            tap={`Send for ${stud.name}, ${studPrice(stud.stock).toLocaleString()} Gold`}
            swipe={`Swipe to send for ${stud.name}, ${studPrice(stud.stock).toLocaleString()}`} onPay={onVisitStud} />
        </div>
      )}
      {stud && !alone && noStud && <p className="sa-animal-quiet">{noStud}</p>}
    </section>
  );
}
