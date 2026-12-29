"use client";

import { useEffect, useRef, useState, type RefObject } from "react";
import clsx from "clsx";
import type { Action } from "@/lib/stackacres/farm-actions";
import { kindFor } from "@/lib/stackacres/hunt-anatomy";
import type { ShotResult, Spot } from "@/lib/stackacres/hunt-shot";
import { SPRITES, SPRITE_SHEET } from "@/lib/stackacres/hunt-sprites";
import { FOUL_WORDS, MISS_WORDS, PART_WORDS, huntScore, type Miss } from "@/lib/stackacres/hunt-words";
import type { HuntStarted, ShotOutcome } from "@/lib/stackacres/hunt-types";
import { QUARRY_CATALOGUE, QUARRY_SPECIES, isBigGame, type HuntingWeapon, type QuarrySpecies } from "@/lib/stackacres/hunting";
import { machineItemLabel } from "@/lib/stackacres/machine-items";
import { verdictWord } from "@/lib/stackacres/restaurant-cooking";
import { breathSound, bowShotSound, bulletSound, goldSound, loadRifleSamples, rifleShotSound, stalkSound } from "@/lib/audio/stackacres-sfx";
import type { FarmActionResult } from "./farm-action-result";
import type { HuntCue, StackAcresWorldApi } from "./world-contract";

/**
 * A hunt, from the first track to the verdict (lib/stackacres/hunt-band.ts,
 * lib/stackacres/hunt-shot.ts).
 *
 * Nothing talks over it. The animals say what they are doing by how they stand,
 * and the scope says where the bullet went. The stalk and the shot each get a
 * percentage at the end, so a miss says which half to work on. The verdict is
 * worked out from the same rules the server replays; what goes in the pack
 * waits for the server's answer.
 */

const LOST = {
  gone: "They got away. Nothing was hurt.",
  charged: "It ran you off! Give it more room.",
  left: "You let them be.",
  nowhere: "No fresh tracks here. Try another part of the woods.",
} as const;

const VERDICT_MS = 3_400;
/** How long the clearing is left to be looked at before the score covers it. */
const HIT_VERDICT_MS = 3_000;
const MISS_VERDICT_MS = 1_900;

interface Verdict {
  readonly key: number;
  readonly practice: boolean;
  readonly seed: number;
  readonly shots: number;
  readonly species: QuarrySpecies;
  readonly stalk: number;
  readonly result: ShotResult;
  readonly departure: Pick<Spot, "kind" | "frame"> | null;
  /** What went in the pack, once the server has said. */
  readonly haul: string | null;
}

interface HuntGameProps {
  readonly world: RefObject<StackAcresWorldApi | null>;
  readonly act: (action: Action) => Promise<FarmActionResult>;
  readonly weapon: HuntingWeapon;
  readonly level: number;
  readonly assist: boolean;
  readonly toast: (text: string) => void;
}

interface HuntGame {
  readonly active: boolean;
  /** The server found a trail: play it. */
  readonly begin: (started: HuntStarted) => void;
  /** The server settled the shots. */
  readonly settle: (attemptId: string, shot: ShotOutcome) => void;
  /** The shot on its own, for nothing. */
  readonly practice: () => void;
  readonly ui: React.ReactNode;
}

export function useHuntGame({ world, act, weapon, level, assist, toast }: HuntGameProps): HuntGame {
  const [stage, setStage] = useState<"none" | "stalk" | "shot">("none");
  /** Read out, not shown: the scope draws it. */
  const [heard, setHeard] = useState("");
  const [verdict, setVerdict] = useState<Verdict | null>(null);
  const [target, setTarget] = useState<QuarrySpecies>("deer");
  const [practising, setPractising] = useState(false);
  const count = useRef(0);
  const reportTimer = useRef<number | undefined>(undefined);
  const currentAttempt = useRef<string | null>(null);
  /** What came home, if the server answers before the verdict is up. */
  const haul = useRef<string | null>(null);

  useEffect(() => () => window.clearTimeout(reportTimer.current), []);

  useEffect(() => {
    if (!verdict || verdict.practice) return;
    const timer = window.setTimeout(() => setVerdict(null), VERDICT_MS);
    return () => window.clearTimeout(timer);
  }, [verdict]);

  const play = (hunt: { species: QuarrySpecies; weapon: HuntingWeapon; level: number; seed: number; assist: boolean; attemptId: string | null }) => {
    const { attemptId, ...rest } = hunt;
    const free = attemptId === null;
    let fired = false;
    window.clearTimeout(reportTimer.current);
    currentAttempt.current = attemptId;
    setVerdict(null);
    setPractising(free);
    if (free) setTarget(hunt.species);
    setStage("stalk");
    setHeard("");
    loadRifleSamples();
    world.current?.startHunt({
      ...rest,
      practice: free,
      onCue: (_cue: HuntCue, miss: Miss | null) => setHeard(miss ? MISS_WORDS[miss] : ""),
      onAim: () => setStage("shot"),
      onBack: () => setStage("stalk"),
      onSound: (sound) => {
        if (sound === "draw") breathSound();
        else if (sound === "loose") (hunt.weapon === "bow" ? bowShotSound : rifleShotSound)();
        else if (sound === "hit" || sound === "miss") bulletSound(sound === "hit");
        else stalkSound(sound);
      },
      onShot: ({ stalk, young, antlers, arrows, result }) => {
        fired = true;
        // It walks away undisturbed, but bolts after the first miss.
        const departure = result.miss === "late"
          ? { kind: kindFor(hunt.species, { young, antlers }), frame: arrows.length > 1 ? "flee1" : "walk1" }
          : null;
        // Told only once it has been seen.
        reportTimer.current = window.setTimeout(() => {
          count.current += 1;
          setVerdict({ key: count.current, practice: free, species: hunt.species, seed: hunt.seed, shots: arrows.length, stalk, result, departure, haul: haul.current });
          if (result.zone !== "miss" && !result.foul) goldSound();
        }, result.zone === "miss" || result.zone === "bad" ? MISS_VERDICT_MS : HIT_VERDICT_MS);
        haul.current = null;
        if (attemptId !== null) void act({ action: "take-shot", attemptId, stalk, young, antlers, arrows });
      },
      onLost: (why) => {
        if (free) {
          window.clearTimeout(reportTimer.current);
          return;
        }
        if (fired) return;
        void act({ action: "abandon-hunt", attemptId });
        toast(LOST[why]);
      },
      onClosed: () => {
        setStage("none");
      },
    });
  };

  const practiseOn = (species: QuarrySpecies, seed = Math.floor(Math.random() * 2 ** 31)) =>
    play({ species, weapon, level, assist, seed, attemptId: null });

  const foul = verdict?.result.foul ?? null;
  const landed = verdict !== null && verdict.result.zone !== "miss" && foul === null;
  const score = verdict ? (verdict.practice ? verdict.result.score : huntScore(verdict.stalk, verdict.result.score)) : 0;
  const missedTitle = verdict?.departure ? "Too late" : "It got away";

  return {
    active: stage !== "none",
    begin: (started) => play(started),
    settle: (attemptId, shot) => {
      if (currentAttempt.current !== attemptId) return;
      let text = shot.spooked ?? null;
      if (shot.harvest) {
        const parts = shot.harvest.quantity > 0 ? [machineItemLabel(shot.harvest.item, shot.harvest.quantity)] : [];
        if (shot.harvest.pelts > 0) parts.push(machineItemLabel("pelt", shot.harvest.pelts));
        text = `${parts.join(" and ")}. +${shot.xp} Hunting`;
      }
      haul.current = text;
      setVerdict((was) => (was && !was.practice ? { ...was, haul: text } : was));
    },
    practice: () => practiseOn("deer"),
    ui: (
      <>
        {stage !== "none" && (
          <div className={clsx("sa-hunt-bar", stage === "shot" && "is-shot")}>
            <p className="sr-only" role="status">{heard}</p>
            {!verdict && (
              <button type="button" className="sa-hunt-leave" onClick={() => world.current?.endHunt()}>
                {practising ? "Done" : "Leave"}
              </button>
            )}
          </div>
        )}
        {verdict && (
          <section key={verdict.key} className={clsx("sa-hunt-verdict", landed ? "is-landed" : "is-missed")} role="status" aria-label="How the hunt went">
            <h2>{landed ? `${verdictWord(score / 100)}: ${score}%` : foul ? "A bad shot" : missedTitle}</h2>
            <Report verdict={verdict} />
            {!verdict.practice && !foul && <Bar name="Stalk" value={verdict.stalk} />}
            {!foul && <Bar name="Shot" value={verdict.result.score} />}
            <p>
              {verdict.practice
                ? foul
                  ? FOUL_WORDS[foul]
                  : landed
                  ? `${QUARRY_CATALOGUE[verdict.species].label} · ${verdict.shots === 1 ? "First shot" : "Second shot"}`
                  : verdict.result.miss ? MISS_WORDS[verdict.result.miss] : ""
                : verdict.haul ??
                  (foul
                    ? FOUL_WORDS[foul]
                    : landed
                    ? `${QUARRY_CATALOGUE[verdict.species].label}${verdict.result.zone === "prime" && isBigGame(verdict.species) ? ", prime cut" : ""}.`
                    : verdict.result.miss ? MISS_WORDS[verdict.result.miss] : "")}
            </p>
            {verdict.practice && stage === "none" && (
              <div className="sa-hunt-keys">
                <select aria-label="Practice animal" value={target} onChange={(event) => setTarget(event.target.value as QuarrySpecies)}>
                  {QUARRY_SPECIES.filter((species) => weapon === "rifle" || !QUARRY_CATALOGUE[species].heavy).map((species) => (
                    <option key={species} value={species}>{QUARRY_CATALOGUE[species].label}</option>
                  ))}
                </select>
                <button type="button" className="sa-cta" onClick={() => practiseOn(target, target === verdict.species ? verdict.seed : undefined)}>
                  {target === verdict.species ? "Retry" : "Try"}
                </button>
                <button type="button" className="sa-sheet-close" onClick={() => setVerdict(null)}>Done</button>
              </div>
            )}
          </section>
        )}
      </>
    ),
  };
}

/** The animal as it left, or as it stood with the point of impact. */
function Report({ verdict }: { verdict: Verdict }) {
  const { spot, part, foul } = verdict.result;
  const picture = spot ?? verdict.departure;
  if (!picture) return null;
  // A wounded one's line from the server already names the part.
  const words = part && (foul !== "wounded" || verdict.practice) ? PART_WORDS[part] : null;
  const sprite = SPRITES[picture.kind];
  const frame = sprite.frames[picture.frame];
  if (!frame) return null;
  // Big animals at their own size, small ones brought up to be seen.
  const scale = Math.max(1, Math.min(3, Math.floor(130 / sprite.w)));
  return (
    <figure className="sa-hunt-report">
      <div
        aria-hidden="true"
        style={{
          width: sprite.w * scale,
          height: sprite.h * scale,
          backgroundImage: `url(${SPRITE_SHEET.url})`,
          backgroundSize: `${SPRITE_SHEET.width * scale}px ${SPRITE_SHEET.height * scale}px`,
          backgroundPosition: `${-frame.x * scale}px ${-frame.y * scale}px`,
        }}
      >
        {spot && <i style={{ left: (spot.x + sprite.w / 2) * scale, top: (sprite.h - 1 - spot.y) * scale }} />}
      </div>
      {words && <figcaption>{words}</figcaption>}
    </figure>
  );
}

function Bar({ name, value }: { name: string; value: number }) {
  return (
    <div className="sa-hunt-score">
      <span>{name}</span>
      <i aria-hidden="true"><b style={{ width: `${value}%` }} /></i>
      <strong>{value}%</strong>
    </div>
  );
}
