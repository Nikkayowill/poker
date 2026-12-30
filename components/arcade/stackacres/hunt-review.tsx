"use client";

import { useMemo, useState } from "react";
import { journalSound } from "@/lib/audio/stackacres-sfx";
import { useModalDismiss } from "@/components/use-modal-dismiss";
import { kindFor } from "@/lib/stackacres/hunt-anatomy";
import { reviewArrow, type HuntBook, type HuntReview } from "@/lib/stackacres/hunt-review";
import { CALL_REACTION_MS, rangeFor, spriteOf, type ShotParams, type ShotResult } from "@/lib/stackacres/hunt-shot";
import { SPRITES, SPRITE_SHEET, type SpriteKind } from "@/lib/stackacres/hunt-sprites";
import { huntScore, MISS_WORDS, PART_WORDS, lostPrimeCut, quarryGives } from "@/lib/stackacres/hunt-words";
import { QUARRY_CATALOGUE, QUARRY_SPECIES, WEAPON_LABELS, type HuntingWeapon, type QuarrySpecies } from "@/lib/stackacres/hunting";
import { clamp } from "@/lib/stackacres/maths";

export interface Verdict extends HuntReview {
  practice: boolean;
  result: ShotResult;
  haul: string | null;
  /** The meat it gave, once the farm has it. */
  brought: "meat" | "prime_venison" | null;
  record: string | null;
  /** Why nothing is in the pack, when the farm turned the shot down or has not answered. */
  unsaved: string | null;
}

/** Use the exact sprite cell the rules tested, including its direction. */
function Animal({ kind, frame }: { kind: SpriteKind; frame: string }) {
  const { w, h, frames } = SPRITES[kind];
  const { x, y } = frames[frame];
  return (
    <svg x={-w / 2} y={1 - h} width={w} height={h} viewBox={`${x} ${y} ${w} ${h}`} overflow="hidden">
      <image href={SPRITE_SHEET.url} width={SPRITE_SHEET.width} height={SPRITE_SHEET.height} />
    </svg>
  );
}

function Clearing() {
  return (
    <g shapeRendering="crispEdges">
      <path fill="#f4bf82" d="M0 0H320V150H0Z" />
      <path fill="#ffe1a0" d="M0 54H320V112H0Z" />
      <path fill="#fff1bd" d="M255 13h14v4h5v5h4v14h-4v5h-5v4h-14v-4h-5v-5h-4V22h4v-5h5Z" />
      <path fill="#fff1bd" d="M18 28h33v-4h28v4h18v3H18zM201 47h25v-3h20v3h14v2h-59z" />
      <path fill="#b28678" d="M0 48h24v5h17v6h12v7h12v5h19v6h22v8h65v-9h22v-7h21v-7h20v-6h28v6h58v52H0Z" />
      <path fill="#688475" d="M0 60h16v6h24v8h25v7h19v5h20v6h18v7h81v-6h18v-7h19v-6h17v-5h14v-7h49v54H0Z" />
      <path fill="#819657" d="M0 104h320v46H0Z" />
      <path fill="#abb259" d="M39 110h239v4H39zM90 126h153v3H90zM9 136h96v3H9zM262 133h50v3h-50z" />
      {[4, 23, 45, 56, 276, 300, 317].map((x, i) => (
        <g key={x} transform={`translate(${x} 112) scale(${[1.65, 1.1, 0.66, 0.4, 0.62, 1.35, 1.85][i]})`} fill={i % 2 ? "#395e50" : "#26493f"}>
          <path d="M-2 0v-8h-13v-4h3v-5h4v-4h-4v-4h4v-6h3v-4h-4v-4h4v-6h3v-7h4v7h3v6h4v4H5v4h3v6h4v4H8v4h4v5h3v4H2v8Z" />
        </g>
      ))}
      <path fill="#4e713e" d="M0 118h27v5h14v11h19v5h17v5h159v-4h22v-6h17v-8h27v-6h18v30H0Z" />
    </g>
  );
}

function ReviewFrame({ review, ms }: { review: ReturnType<typeof reviewArrow>; ms: number }) {
  const { kind, from, flight, aim, impact, mark } = review;
  const { w, h } = SPRITES[kind];
  const scale = Math.min(3, 110 / h, 178 / w);
  const animal = review.at(ms);
  const screenX = (x: number) => 160 + (x - from.x) * scale;
  const screenY = (y: number) => 122 - y * scale;
  const x = screenX(animal.x);
  const ax = screenX(aim.x), ay = screenY(aim.y);
  const ix = screenX(impact.x), iy = screenY(impact.y);
  const onScreen = ix >= 7 && ix <= 313 && iy >= 7 && iy <= 143;
  const showMark = animal.act !== "gone" && animal.act !== "startle";
  return (
    <svg className="sa-hunt-landscape" viewBox="0 0 320 150" aria-hidden="true">
      <Clearing />
      <ellipse cx={x} cy={122} rx={w * scale * 0.32} ry="4" fill="#243a29" opacity=".45" />
      <g transform={`translate(${x} 122) scale(${animal.facing * scale} ${scale})`}>
        <Animal kind={kind} frame={animal.frame} />
        {showMark && <ellipse cx={mark.x} cy={-mark.y} rx={mark.rx} ry={mark.ry} fill="#fff6c633" stroke="white" strokeWidth={1.5 / scale} />}
      </g>
      {ms >= 0 && <path d={`M${ax - 6} ${ay}h12M${ax} ${ay - 6}v12`} stroke="#fff" strokeWidth="2" style={{ filter: "drop-shadow(1px 1px #332536)" }} />}
      {ms === flight && impact.miss !== "late" && <>
        <line x1={ax} y1={ay} x2={ix} y2={iy} stroke="#342333" strokeDasharray="3 2" strokeWidth="1.5" />
        {onScreen ? <circle cx={ix} cy={iy} r="4" fill="#ffdb4d" stroke="#342333" strokeWidth="2" /> :
          <path d="M-5 -5L5 0L-5 5Z" fill="#ffdb4d" stroke="#342333" strokeWidth="2"
            transform={`translate(${clamp(ix, 9, 311)} ${clamp(iy, 9, 141)}) rotate(${Math.atan2(iy - 75, ix - 160) * 180 / Math.PI})`} />}
      </>}
    </svg>
  );
}

export function EmptyClearing({ params, called, retry, close }: {
  params: ShotParams; called: boolean; retry: () => void; close: () => void;
}) {
  const { closeButtonRef, onBackdropMouseDown } = useModalDismiss(close);
  const kind = spriteOf(params);
  const { w, h } = SPRITES[kind];
  const scale = Math.min(3, 105 / h, 155 / w);
  return (
    <div className="sa-hunt-overlay" onMouseDown={onBackdropMouseDown}>
      <section className="sa-hunt-verdict" role="dialog" aria-modal="true" aria-label="No shot taken">
        <svg className="sa-hunt-landscape" viewBox="0 0 320 150" aria-hidden="true">
          <Clearing />
          <g transform={`translate(202 118) scale(${scale})`}><Animal kind={kind} frame="flee1" /></g>
        </svg>
        <div className="sa-hunt-summary">
          <small>{QUARRY_CATALOGUE[params.species].label} · No shot taken</small>
          <h2>{params.young ? "Safe passage" : called ? "It bolted" : "It moved on"}</h2>
          <p>{params.young ? "You let the young one pass. Look for an adult." : called ?
            "The whistle only buys a moment. Line up first and leave time for the shot to travel." :
            "Watch for a pause between steps. A whistle can stop a moving animal briefly."}</p>
          <div className="sa-hunt-keys">
            <button type="button" className="sa-cta" onClick={retry}>{params.young ? "Practice on adult" : "Retry free"}</button>
            <button type="button" className="sa-sheet-close" ref={closeButtonRef} onClick={close}>Done</button>
          </div>
        </div>
      </section>
    </div>
  );
}

export function ShotReview({ verdict, order, retry, practice, close }: {
  verdict: Verdict;
  order: string | null;
  retry: (params: ShotParams) => void;
  practice: (species: QuarrySpecies) => void;
  close: () => void;
}) {
  const { closeButtonRef, onBackdropMouseDown } = useModalDismiss(close);
  const { params, arrows, result, haul, record } = verdict;
  const [index, setIndex] = useState(arrows.length - 1);
  const [target, setTarget] = useState(params.species);
  const [offset, setOffset] = useState<number | null>(null);
  const review = useMemo(() => reviewArrow(verdict, index), [verdict, index]);
  const { impact, flight, start, tip, whistle } = review;
  const ms = offset ?? flight;
  const score = verdict.practice ? result.score : huntScore(params.stalk, result.score);
  const title = result.foul ? (result.foul === "young" ? "Young animal" : "Wounded") :
    result.miss === "late" ? "Too late" : result.zone === "miss" ? "It got away" :
    result.zone === "prime" ? "Heart shot" : "Clean shot";
  const cue = whistle !== null && ms >= whistle && ms < 0 ? (ms < whistle + CALL_REACTION_MS ? "Whistle" : "Alert") : null;
  const time = cue ? `${cue} · ${-ms} ms before release` : ms < 0 ? `${-ms} ms before release` : ms === 0 ? "Release" : ms === flight ? `Arrival · ${flight} ms` : `In flight · ${ms} ms`;
  const outcome = impact.miss ? MISS_WORDS[impact.miss] : impact.part ? PART_WORDS[impact.part] : "";
  const last = index === arrows.length - 1;
  const primeNote = lostPrimeCut(params.species, impact.part, params.assist);
  const serverNote = haul?.startsWith(outcome) ? haul.slice(outcome.length).trim() : haul;
  return (
    <div className="sa-hunt-overlay" onMouseDown={onBackdropMouseDown}>
      <section className="sa-hunt-verdict" role="dialog" aria-modal="true" aria-label="How the hunt went">
        <div className="sa-hunt-picture">
          <ReviewFrame review={review} ms={ms} />
          <div className="sa-hunt-timeline">
            <span>{time}</span>
            {arrows.length > 1 && arrows.map((_, i) =>
              <button key={i} type="button" aria-pressed={i === index} onClick={() => { setIndex(i); setOffset(null); }}>Shot {i + 1}</button>)}
          </div>
          <input aria-label="Review shot" type="range" min={start} max={flight} value={ms} aria-valuetext={time}
            onChange={(e) => setOffset(e.target.valueAsNumber)} />
          <div className="sa-hunt-legend">
            <span>{whistle === null ? "＋ Aim at release" : "＋ Aim"}</span>
            {whistle !== null && <span>Call {whistle} ms</span>}
            <span>● Arrival</span>
          </div>
        </div>
        <div className="sa-hunt-summary">
          <small>{verdict.practice ? "Practice · " : ""}{QUARRY_CATALOGUE[params.species].label} · {WEAPON_LABELS[params.weapon]} · {rangeFor(params)} yd</small>
          <h2>{title}{!result.foul && result.zone !== "miss" && ` · ${score}%`}</h2>
          <p>{arrows.length > 1 && <b>Shot {index + 1} · </b>}{impact.miss === "late" ? null : outcome} {tip}</p>
          {!verdict.practice && <>
            <strong>{record}</strong>
            <p role="status">{verdict.unsaved ?? (haul === null ? "Saving…" : last ? serverNote : null)}</p>
            {verdict.brought && last && primeNote && <p>{primeNote}</p>}
            {order && <p>{order}</p>}
            <small>Stalk {params.stalk}% · Shot {result.score}%</small>
          </>}
          <div className="sa-hunt-keys">
            {verdict.practice && <select aria-label="Practice animal" value={target} onChange={(e) => setTarget(e.target.value as QuarrySpecies)}>
              {QUARRY_SPECIES.filter((s) => params.weapon === "rifle" || !QUARRY_CATALOGUE[s].heavy).map((s) => (
                <option key={s} value={s}>{QUARRY_CATALOGUE[s].label}</option>
              ))}
            </select>}
            <button type="button" className="sa-cta" onClick={() => target !== params.species || params.young ? practice(target) : retry(params)}>
              {verdict.practice ? target === params.species ? "Retry" : "Try" : params.young ? "Practice on adult" : "Retry free"}
            </button>
            <button type="button" className="sa-sheet-close" ref={closeButtonRef} onClick={close}>Done</button>
          </div>
        </div>
      </section>
    </div>
  );
}

const NOTES: Record<QuarrySpecies, string> = {
  rabbit: "A long pair of prints. Stop between hops and let the smaller kits pass.",
  squirrel: "Short, quick hops. Watch the head before the next dash.",
  turkey: "Three toes in the dirt. Wait through a long look before moving.",
  pheasant: "Short steps between pecks. Creep while the beak is down.",
  raccoon: "Broad pads. It listens well, so rain helps hide your steps.",
  fox: "Paired toe marks. It covers ground quickly and barely pauses after a miss.",
  coyote: "Long strides. Approach against the wind and listen for a warning.",
  deer: "Split hooves. Watch the whole herd. One lookout can start them all running.",
  boar: "Look for dewclaws behind the hoof. Keep your distance to avoid a charge.",
  elk: "Watch for the calf. A patient approach makes the long shot easier.",
  bear: "Broad paw prints. Stay downwind and leave room for the cub.",
};

export function FieldJournal({ book, weapon, assist, practice, close }: {
  book: HuntBook; weapon: HuntingWeapon; assist: boolean; practice: (s: QuarrySpecies) => void; close: () => void;
}) {
  const { closeButtonRef, onBackdropMouseDown } = useModalDismiss(close);
  const [selected, select] = useState<QuarrySpecies>("deer");
  const entry = book[selected];
  const def = QUARRY_CATALOGUE[selected];
  const locked = def.heavy && weapon === "bow";
  return (
    <div className="sa-hunt-overlay" onMouseDown={onBackdropMouseDown}>
      <section className="sa-hunt-verdict sa-hunt-journal" role="dialog" aria-modal="true" aria-label="Field journal">
        <div>
          <h2>Field journal</h2>
          <small>{Object.keys(book).length} of {QUARRY_SPECIES.length} harvested on this device</small>
          <div className="sa-hunt-stamps">
            {QUARRY_SPECIES.map((species) => {
              const kind = kindFor(species, { antlers: true });
              const { w, h, frames } = SPRITES[kind];
              const { x, y } = frames.graze0;
              return <button type="button" key={species} aria-pressed={species === selected}
                aria-label={QUARRY_CATALOGUE[species].label} onClick={() => { journalSound(); select(species); }}>
                <svg viewBox={`${x} ${y} ${w} ${h}`} style={{ width: `min(100%, calc(var(--portrait-height) * ${w / h}))` }} aria-hidden="true">
                  <image href={SPRITE_SHEET.url} width={SPRITE_SHEET.width} height={SPRITE_SHEET.height} />
                </svg>
                {book[species] && <span aria-label="Harvested">★</span>}
              </button>;
            })}
          </div>
        </div>
        <div className="sa-hunt-summary">
          <small>{{ day: "Daylight", twilight: "Dawn & dusk", night: "Night" }[def.active]} · {def.bigGame ? "Tag required" : "No tag"}</small>
          <h2>{def.label}</h2>
          <p>{NOTES[selected]}</p>
          <p>{quarryGives(selected, assist)}</p>
          <strong>{entry ? `Best ${entry.score}% · ${WEAPON_LABELS[entry.weapon]}${entry.prime ? " · Heart" : ""}` : "No harvest yet"}</strong>
          <div className="sa-hunt-keys">
            <button type="button" className="sa-cta" disabled={locked} onClick={() => practice(selected)}>{locked ? "Rifle needed" : "Practice free"}</button>
            <button type="button" className="sa-sheet-close" ref={closeButtonRef} onClick={close}>Done</button>
          </div>
        </div>
      </section>
    </div>
  );
}
