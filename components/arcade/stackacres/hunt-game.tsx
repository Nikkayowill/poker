"use client";

import { useEffect, useRef, useState, type RefObject } from "react";
import clsx from "clsx";
import type { Action } from "@/lib/stackacres/farm-actions";
import type { HuntPick, ShotParams } from "@/lib/stackacres/hunt-shot";
import { readHuntBook, recordHunt, type HuntBook } from "@/lib/stackacres/hunt-review";
import { LOST_WORDS, MISS_WORDS, type Miss } from "@/lib/stackacres/hunt-words";
import type { HuntStarted, ShotOutcome } from "@/lib/stackacres/hunt-types";
import { QUARRY_CATALOGUE, type HuntingWeapon, type QuarrySpecies } from "@/lib/stackacres/hunting";
import { EmptyClearing, FieldJournal, ShotReview, type Verdict } from "./hunt-review";
import { machineItemLabel, type MachineItemId } from "@/lib/stackacres/machine-items";
import { breathSound, bowShotSound, bulletSound, goldSound, journalSound, loadRifleSamples, rifleShotSound, stalkSound, whistleSound } from "@/lib/audio/stackacres-sfx";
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
 * waits for the server's answer, and so does the chime for it. Closing the
 * review early does not lose that answer: it comes as a notice once the
 * hunting screens are gone.
 */

/** Waits between sending an unconfirmed shot again. The server settles a hunt once, so asking again is safe. */
const RESEND_WAITS_MS = [4_000, 10_000, 20_000, 40_000, 60_000];

const SHOT_KEPT = "The farm hasn’t answered yet. Your shot is kept, and sent again while this tab is open.";

function localRecords(key: string): HuntBook {
  try {
    return readHuntBook(localStorage.getItem(key));
  } catch {
    return {};
  }
}

interface HuntGameProps {
  readonly save: RefObject<string>;
  readonly world: RefObject<StackAcresWorldApi | null>;
  readonly act: (action: Action) => Promise<FarmActionResult>;
  readonly weapon: HuntingWeapon;
  readonly level: number;
  readonly assist: boolean;
  readonly toast: (text: string) => void;
  /** What a good does for the open town order. */
  readonly orderFor: (item: MachineItemId) => string | null;
}

interface HuntGame {
  readonly active: boolean;
  /** A shot is still being sent. A new hunt now would end the one it belongs to. */
  readonly settling: boolean;
  /** The server found a trail: play it. */
  readonly begin: (started: HuntStarted) => void;
  /** The server settled the shots. */
  readonly settle: (attemptId: string, shot: ShotOutcome) => void;
  /** The shot on its own, for nothing. */
  readonly practice: () => void;
  readonly openJournal: () => void;
  readonly ui: React.ReactNode;
}

export function useHuntGame({ world, act, weapon, level, assist, toast, save, orderFor }: HuntGameProps): HuntGame {
  const [stage, setStage] = useState<"none" | "stalk" | "shot">("none");
  /** Read out, not shown: the scope draws it. */
  const [heard, setHeard] = useState("");
  const [verdict, setVerdict] = useState<Verdict | null>(null);
  const [escape, setEscape] = useState<{ params: ShotParams; called: boolean } | null>(null);
  const [journal, setJournal] = useState<HuntBook | null>(null);
  const [practising, setPractising] = useState(false);
  const notes = useRef<{ key: string; book: HuntBook } | null>(null);
  const records = () => {
    const key = `sa-hunting:v1:${save.current}`;
    if (notes.current?.key !== key) notes.current = { key, book: localRecords(key) };
    return notes.current;
  };
  const pending = useRef<{ id: string; weapon: HuntingWeapon; save: string } | null>(null);
  /** The hunt whose shot is still being sent. */
  const [sending, setSending] = useState<string | null>(null);
  /** The shot whose review is up, or about to be. */
  const reviewing = useRef<string | null>(null);
  const sceneOpen = useRef(false);
  /** The farm confirmed a harvest before the scene uncovered its review. */
  const chimeOwed = useRef(false);
  /** An answer to a shot whose review was already closed. */
  const [late, setLate] = useState<{ text: string; harvested: boolean; save: string } | null>(null);
  const told = useRef<typeof late>(null);
  /** The newest `act`: a resend can outlive the render its hunt began in. */
  const send = useRef(act);
  useEffect(() => { send.current = act; }, [act]);
  const stopWaiting = useRef<(() => void) | null>(null);
  useEffect(() => () => stopWaiting.current?.(), []);
  /** Runs `again` after the wait, or once the connection is back if that is later. */
  const afterWait = (ms: number, again: () => void) => {
    stopWaiting.current?.();
    const stop = () => {
      window.clearTimeout(timer);
      window.removeEventListener("online", go);
    };
    const go = () => {
      stop();
      again();
    };
    const timer = window.setTimeout(() => {
      if (navigator.onLine) go();
      else window.addEventListener("online", go);
    }, ms);
    stopWaiting.current = stop;
  };
  const idle = stage === "none" && !verdict && !escape && !journal;
  useEffect(() => {
    if (!late || !idle || told.current === late) return;
    told.current = late;
    if (late.save !== save.current) return;
    if (late.harvested) goldSound();
    toast(late.text);
  }, [late, idle, toast, save]);
  const play = (hunt: Omit<HuntStarted, "attemptId"> & {
    attemptId: string | null;
    practiceSetup?: Omit<HuntPick, "young">;
  }) => {
    const { attemptId, ...rest } = hunt;
    const free = attemptId === null;
    const paramsFor = (pick: HuntPick): ShotParams => ({
      species: hunt.species, seed: hunt.seed, weapon: hunt.weapon, level: hunt.level, assist: hunt.assist, ...pick,
    });
    let watching: HuntPick | null = null;
    let called = false;
    let fired = false;
    let practiceClean = false;
    reviewing.current = null;
    sceneOpen.current = true;
    chimeOwed.current = false;
    setVerdict(null);
    setEscape(null);
    setPractising(free);
    setJournal(null);
    setStage("stalk");
    setHeard("");
    loadRifleSamples();
    world.current?.startHunt({
      ...rest,
      practice: free,
      onCue: (_cue: HuntCue, miss: Miss | null) => setHeard(miss ? MISS_WORDS[miss] : ""),
      onAim: (pick) => { watching = pick; setStage("shot"); },
      onBack: () => { watching = null; setStage("stalk"); },
      onSound: (sound) => {
        if (sound === "whistle") {
          called = true;
          setHeard("Whistle. A short pause, then it bolts.");
          whistleSound();
        } else if (sound === "draw") breathSound();
        else if (sound === "loose") (hunt.weapon === "bow" ? bowShotSound : rifleShotSound)();
        else if (sound === "hit" || sound === "miss") bulletSound(sound === "hit");
        else stalkSound(sound);
      },
      onShot: ({ arrows, result, ...pick }) => {
        fired = true;
        const params = paramsFor(pick);
        // Practice has nothing to confirm. A real hunt chimes when the farm says so.
        practiceClean = free && result.zone !== "miss" && !result.foul;
        // The scene itself decides when to uncover the review. A second
        // timer used to let the map take input between the two views.
        setVerdict({ practice: free, params, arrows, result, haul: null, brought: null, record: null, unsaved: null });
        if (attemptId !== null) {
          pending.current = { id: attemptId, weapon: hunt.weapon, save: save.current };
          reviewing.current = attemptId;
          setSending(attemptId);
          const doneSending = () => setSending((id) => (id === attemptId ? null : id));
          const shot: Action = { action: "take-shot", attemptId, ...pick, arrows };
          const hit = result.zone !== "miss" && !result.foul;
          const settled = () => pending.current?.id !== attemptId || pending.current.save !== save.current;
          const report = (change: Partial<Verdict>, unseen: string | null) => {
            if (reviewing.current === attemptId) setVerdict((was) => (was && !was.practice ? { ...was, ...change } : was));
            else if (unseen) setLate({ text: unseen, harvested: false, save: save.current });
          };
          /** `unsure`: an earlier try may have been saved, so a refusal now is no proof of a loss. */
          const settleShot = async (tries: number, unsure: boolean): Promise<void> => {
            const answer = await send.current(shot);
            if (settled()) return doneSending();
            if (answer.ok) {
              doneSending();
              // Saved, but what came of it was lost on the way.
              pending.current = null;
              const haul = hit ? "Saved. Look in your pack for what came home." : "Saved.";
              report({ haul, unsaved: null }, hit ? haul : null);
              return;
            }
            const maybeSaved = unsure || !!answer.unanswered;
            // Only a refusal that came with the farm is the farm's own no. Offline, throttled or cut off is not.
            if (!answer.unsaid && tries < RESEND_WAITS_MS.length) {
              report({ unsaved: SHOT_KEPT }, null);
              afterWait(RESEND_WAITS_MS[tries], () => {
                if (settled()) doneSending();
                else void settleShot(tries + 1, maybeSaved);
              });
              return;
            }
            // Out of tries or refused. Never keep the woods shut for good over an answer that may not come.
            doneSending();
            // The farm still holds an unanswered one for its own next resend.
            if (!answer.unanswered) pending.current = null;
            const unsaved = answer.unanswered
              ? "The farm hasn’t answered yet. Your shot is kept, and sent again when you sleep, leave or come back to this tab."
              : `No harvest was confirmed. ${answer.message}${maybeSaved ? " Look in your pack before you hunt again." : ""}`;
            // An unsaid refusal shows nowhere else. The farm's own banner covers the rest.
            report({ unsaved }, answer.unsaid ? unsaved : null);
          };
          void settleShot(0, false);
        }
      },
      onLost: (why) => {
        if (free && why === "left") {
          practiceClean = false;
          setVerdict(null);
          return;
        }
        if (fired) return;
        if (attemptId !== null) void act({ action: "abandon-hunt", attemptId });
        if (why === "gone" && watching) {
          stalkSound("fled");
          setEscape({ params: paramsFor(watching), called });
        } else if (!free && !(hunt.encounter && why === "left")) toast(LOST_WORDS[why]);
      },
      onClosed: () => {
        sceneOpen.current = false;
        if (practiceClean || chimeOwed.current) goldSound();
        chimeOwed.current = false;
        setStage("none");
      },
    });
  };

  const practiseOn = (species: QuarrySpecies) =>
    play({ species, weapon, level, assist, seed: Math.floor(Math.random() * 2 ** 31), attemptId: null });
  const retry = ({ species, weapon, level, seed, assist, stalk, antlers, approach }: ShotParams) =>
    play({ species, weapon, level, seed, assist, attemptId: null, practiceSetup: { stalk, antlers: !!antlers, approach } });

  const closeReview = () => {
    reviewing.current = null;
    setVerdict(null);
  };

  return {
    active: stage !== "none" || !!journal || !!verdict || !!escape,
    settling: sending !== null,
    openJournal: () => { journalSound(); setJournal(records().book); },
    begin: (started) => play(started),
    settle: (attemptId, shot) => {
      const trail = pending.current;
      if (!trail || trail.id !== attemptId || trail.save !== save.current) return;
      pending.current = null;
      setSending((id) => (id === attemptId ? null : id));
      const page = records();
      const updated = recordHunt(page.book, shot, trail.weapon);
      let record = null;
      if (updated !== page.book) {
        record = page.book[shot.species] ? "Personal best" : "First harvest";
        page.book = updated;
        setJournal((shown) => shown ? updated : null);
        try {
          if (save.current) localStorage.setItem(page.key, JSON.stringify(updated));
        } catch {
          // The journal still works for this session.
        }
      }
      let text = shot.spooked ?? "";
      if (shot.harvest) {
        const parts = shot.harvest.quantity > 0 ? [machineItemLabel(shot.harvest.item, shot.harvest.quantity)] : [];
        if (shot.harvest.pelts > 0) parts.push(machineItemLabel("pelt", shot.harvest.pelts));
        text = `${parts.join(" and ")}. +${shot.xp} Hunting`;
      }
      if (reviewing.current !== attemptId) {
        // A plain miss was already plain on the review.
        if (shot.harvest || shot.zone !== "miss") {
          setLate({ text: `${QUARRY_CATALOGUE[shot.species].label}: ${text}`, harvested: !!shot.harvest, save: trail.save });
        }
        return;
      }
      if (shot.harvest) {
        if (sceneOpen.current) chimeOwed.current = true;
        else goldSound();
      }
      setVerdict((was) => (was && !was.practice ? { ...was, haul: text, brought: shot.harvest?.quantity ? shot.harvest.item : null, record, unsaved: null } : was));
    },
    practice: () => practiseOn("deer"),
    ui: (
      <>
        {stage !== "none" && (
          <div className={clsx("sa-hunt-bar", stage === "shot" && "is-shot")}>
            <p className="sr-only" role="status">{heard}</p>
            {!verdict && (practising || stage === "shot") && (
              <button type="button" className="sa-hunt-leave" onClick={() => world.current?.endHunt()}>
                {practising ? "Done" : "End aim"}
              </button>
            )}
          </div>
        )}
        {verdict && stage === "none" && (
          <ShotReview verdict={verdict} order={verdict.brought && orderFor(verdict.brought)} practice={practiseOn} retry={retry} close={closeReview} />
        )}
        {escape && stage === "none" && (
          <EmptyClearing {...escape} retry={() => escape.params.young ? practiseOn(escape.params.species) : retry(escape.params)} close={() => setEscape(null)} />
        )}
        {journal && <FieldJournal book={journal} weapon={weapon} assist={assist} practice={practiseOn} close={() => setJournal(null)} />}
      </>
    ),
  };
}
