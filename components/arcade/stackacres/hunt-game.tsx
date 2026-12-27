"use client";

import { useEffect, useRef, useState, type RefObject } from "react";
import clsx from "clsx";
import type { Action } from "@/lib/stackacres/farm-actions";
import { MISS_WORDS, huntScore, type Miss, type ShotResult } from "@/lib/stackacres/hunt-shot";
import type { HuntStarted, ShotOutcome } from "@/lib/stackacres/hunt-types";
import { QUARRY_CATALOGUE, isBigGame, type HuntingWeapon, type QuarrySpecies } from "@/lib/stackacres/hunting";
import { machineItemLabel } from "@/lib/stackacres/machine-items";
import { verdictWord } from "@/lib/stackacres/restaurant-cooking";
import { bowDrawSound, bowLooseSound, goldSound, refusedSound } from "@/lib/audio/stackacres-sfx";
import type { ContractActionResult } from "./TownContractsModal";
import type { HuntCue, StackAcresWorldApi } from "./world-contract";

/**
 * A hunt, from the first track to the verdict: the words and the score over what
 * the map plays (lib/stackacres/hunt-band.ts, lib/stackacres/hunt-shot.ts).
 *
 * It teaches the way the kitchen does, one line at a time by what is happening,
 * and it scores in the kitchen's own words. The stalk and the arrow each get a
 * percentage, so a miss says which half to work on. The verdict shows at once
 * from the same rules the server replays; what goes in the pack waits for the
 * server's answer.
 */

const CUES: Readonly<Record<HuntCue, string>> = {
  trail: "Follow the tracks.",
  closer: "Heads are down. Creep closer.",
  still: "One's looking. Stand still.",
  wind: "They've caught your scent. Circle round, out of the wind.",
  draw: "Close enough. Tap it to take aim.",
  off: "They're off! See where they go.",
  charge: "Look out!",
  again: "They've settled again. Take it slower.",
  ready: "Steady now.",
  hold: "Hold to draw. Drag to aim behind its shoulder.",
  steady: "Drawing.",
  loose: "Let go. Mind the wind, and lead it if it walks.",
  tired: "Your arms are going. Let go or ease off.",
  second: "It's listening. One more arrow.",
  over: "",
};

const LOST = {
  gone: "They got away. Nothing was hurt.",
  charged: "It ran you off! Give a boar more room.",
  left: "You let them be.",
  nowhere: "No fresh tracks here. Try another part of the woods.",
} as const;

const VERDICT_MS = 3_400;
/** The arrow going home, before the score covers it. */
const LAND_MS = 700;

interface Verdict {
  readonly key: number;
  readonly practice: boolean;
  readonly species: QuarrySpecies;
  readonly stalk: number;
  readonly result: ShotResult;
  /** What went in the pack, once the server has said. */
  readonly haul: string | null;
}

export interface HuntGameProps {
  readonly world: RefObject<StackAcresWorldApi | null>;
  readonly act: (action: Action) => Promise<ContractActionResult>;
  readonly weapon: HuntingWeapon;
  readonly level: number;
  readonly assist: boolean;
  readonly toast: (text: string) => void;
}

export interface HuntGame {
  readonly active: boolean;
  /** The server found a trail: play it. */
  readonly begin: (started: HuntStarted) => void;
  /** The server settled the arrows. */
  readonly settle: (shot: ShotOutcome) => void;
  /** The shot on its own, for nothing. */
  readonly practice: () => void;
  readonly ui: React.ReactNode;
}

export function useHuntGame({ world, act, weapon, level, assist, toast }: HuntGameProps): HuntGame {
  const [stage, setStage] = useState<"none" | "stalk" | "shot">("none");
  const [line, setLine] = useState("");
  const [verdict, setVerdict] = useState<Verdict | null>(null);
  const [practising, setPractising] = useState(false);
  const count = useRef(0);
  /** What came home, if the server answers before the verdict is up. */
  const haul = useRef<string | null>(null);

  useEffect(() => {
    if (!verdict || verdict.practice) return;
    const timer = window.setTimeout(() => setVerdict(null), VERDICT_MS);
    return () => window.clearTimeout(timer);
  }, [verdict]);

  const play = (hunt: { species: QuarrySpecies; weapon: HuntingWeapon; level: number; seed: number; assist: boolean; attemptId: string | null }) => {
    const { attemptId, ...rest } = hunt;
    const free = attemptId === null;
    setVerdict(null);
    setPractising(free);
    setStage("stalk");
    setLine(CUES.trail);
    world.current?.startHunt({
      ...rest,
      practice: free,
      onCue: (cue: HuntCue, miss: Miss | null) => {
        if (cue === "over") setLine("");
        else setLine(miss ? `${MISS_WORDS[miss]} ${CUES.second}` : CUES[cue]);
      },
      onAim: () => setStage("shot"),
      onSound: (sound) => {
        if (sound === "draw") bowDrawSound();
        else if (sound === "loose") bowLooseSound();
        else if (sound === "miss") refusedSound();
      },
      onShot: ({ stalk, arrows, result }) => {
        // Told only once the arrow has been seen to land.
        window.setTimeout(() => {
          count.current += 1;
          setVerdict({ key: count.current, practice: free, species: hunt.species, stalk, result, haul: haul.current });
          if (result.zone !== "miss") goldSound();
        }, LAND_MS);
        haul.current = null;
        if (attemptId !== null) void act({ action: "take-shot", attemptId, stalk, arrows });
      },
      onLost: (why) => {
        if (free) return;
        void act({ action: "abandon-hunt" });
        toast(LOST[why]);
      },
      onClosed: () => {
        setStage("none");
        setLine("");
      },
    });
  };

  const practice = () =>
    play({ species: "deer", weapon, level, assist, seed: Math.floor(Math.random() * 2 ** 31), attemptId: null });

  const landed = verdict !== null && verdict.result.zone !== "miss";
  const score = verdict ? (verdict.practice ? verdict.result.score : huntScore(verdict.stalk, verdict.result.score)) : 0;

  return {
    active: stage !== "none",
    begin: (started) => play(started),
    settle: (shot) => {
      let text = shot.spooked ?? null;
      if (shot.harvest) {
        const parts = [machineItemLabel(shot.harvest.item, shot.harvest.quantity)];
        if (shot.harvest.pelts > 0) parts.push(machineItemLabel("pelt", shot.harvest.pelts));
        text = `${parts.join(" and ")}. +${shot.xp} Hunting`;
      }
      haul.current = text;
      setVerdict((was) => (was && !was.practice ? { ...was, haul: text } : was));
    },
    practice,
    ui: (
      <>
        {stage !== "none" && (
          <div className={clsx("sa-hunt-bar", stage === "shot" && "is-shot")}>
            {line && <p key={line} role="status">{line}</p>}
            {!verdict && (
              <button type="button" className="sa-hunt-leave" onClick={() => world.current?.endHunt()}>
                {practising ? "Done" : "Leave"}
              </button>
            )}
          </div>
        )}
        {verdict && (
          <section key={verdict.key} className={clsx("sa-hunt-verdict", landed ? "is-landed" : "is-missed")} role="status" aria-label="How the hunt went">
            <h2>{landed ? `${verdictWord(score / 100)}: ${score}%` : "It got away"}</h2>
            {!verdict.practice && <Bar name="Stalk" value={verdict.stalk} />}
            <Bar name="Shot" value={verdict.result.score} />
            <p>
              {verdict.practice
                ? landed
                  ? verdict.result.zone === "prime" ? "Right in the heart." : "A clean shot."
                  : verdict.result.miss ? MISS_WORDS[verdict.result.miss] : ""
                : verdict.haul ??
                  (landed
                    ? `${QUARRY_CATALOGUE[verdict.species].label}${verdict.result.zone === "prime" && isBigGame(verdict.species) ? ", prime cut" : ""}.`
                    : verdict.result.miss ? MISS_WORDS[verdict.result.miss] : "")}
            </p>
            {verdict.practice && stage === "none" && (
              <div className="sa-hunt-keys">
                <button type="button" className="sa-cta" onClick={practice}>Again</button>
                <button type="button" className="sa-sheet-close" onClick={() => setVerdict(null)}>Done</button>
              </div>
            )}
          </section>
        )}
      </>
    ),
  };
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
