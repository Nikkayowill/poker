"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { BuildBar } from "./build-bar";
import { petSound, setDownSound } from "@/lib/audio/stackacres-sfx";
import type { Action } from "@/lib/stackacres/farm-actions";
import { herdKey, isHerdStock, isPlaced, unplacedHerd, type HerdUnit } from "@/lib/stackacres/herd";
import { FAR_FIELD_MAP_X } from "@/lib/stackacres/far-field-ground";
import { GUARD_DOG_CAP, GUARD_DOG_GOLD, GUARD_DOG_RANGE, type GuardDog } from "@/lib/stackacres/guard-dog";
import type { Tile } from "@/lib/stackacres/empire-buildings";
import type { FarmActionResult } from "./farm-action-result";

type Mode = "closed" | "open";

interface HerdPlaceProps {
  active: boolean;
  area: "homestead" | "empire";
  units: readonly (HerdUnit & { id: string })[];
  dogs: readonly GuardDog[];
  gold: number;
  act: (action: Action, options?: { after?: Promise<unknown> }) => Promise<FarmActionResult>;
}

interface HerdPlace {
  buildMode: boolean;
  cancel: () => void;
  onBuildTap: (tile: Tile) => void;
  controls: React.ReactNode;
  open: (() => void) | null;
  buyDog: (() => void) | null;
}

type Standing = { kind: "animal"; id: string } | { kind: "dog"; id: string };

type Carrying = Standing | { kind: "new-dog" };

function noun(unit: HerdUnit): string {
  if (unit.stock === "pig") return "sheep";
  if (unit.stock === "cattle") return "cow";
  if (unit.stock === "hog") return "hog";
  if (unit.stock === "steer") return "steer";
  return "animal";
}

export function useHerdPlace({ active, area, units, dogs, gold, act }: HerdPlaceProps): HerdPlace {
  const [mode, setMode] = useState<Mode>("closed");
  const [carrying, setCarrying] = useState<Carrying | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // A reply can land after the player has moved on. `turn` counts changes to what is in hand, `closes` counts Done.
  const turn = useRef(0);
  const closes = useRef(0);
  const sending = useRef(new Set<string>());
  /** The last request about each animal. The next one waits for it, or a slow lift could land after the setting down. */
  const lastAsked = useRef(new Map<string, Promise<unknown>>());
  /** Animals still on their way to a square when Done was pressed. One refused and sent back does not reopen the bar. */
  const [dismissed, setDismissed] = useState<ReadonlySet<string>>(new Set());

  const herd = useMemo(() => units.filter((unit) => isHerdStock(unit.stock)), [units]);
  const waiting = useMemo(() => unplacedHerd(herd), [herd]);

  const waitingKey = waiting.map((unit) => unit.id).join(" ");
  const [wasWaiting, setWasWaiting] = useState(waitingKey);
  if (waitingKey !== wasWaiting) {
    const before = wasWaiting ? wasWaiting.split(" ") : [];
    setWasWaiting(waitingKey);
    const arrived = waiting.some((unit) => !before.includes(unit.id) && !dismissed.has(unit.id));
    if (waiting.length > before.length && arrived && active) setMode("open");
  }
  const [wasActive, setWasActive] = useState(active);
  if (active !== wasActive) {
    setWasActive(active);
    if (!active) setMode("closed");
    else if (waiting.length > 0) setMode("open");
  }

  // Dogs stand on the Homestead only, and a dog's square is sent without a map: tapping the Far Field with one in hand
  // would buy or move it on the Homestead, out of sight. An animal in hand goes along.
  const onHomestead = active && area === "homestead";
  const [wasOnHomestead, setWasOnHomestead] = useState(onHomestead);
  if (onHomestead !== wasOnHomestead) {
    setWasOnHomestead(onHomestead);
    if (!onHomestead && carrying !== null && carrying.kind !== "animal") {
      setCarrying(null);
      if (waiting.length === 0) setMode("closed");
    }
  }
  useEffect(() => {
    // Nor does a refusal still on its way put a dog back in hand over there.
    turn.current += 1;
  }, [onHomestead]);

  const canBuyDog = area === "homestead" && dogs.length < GUARD_DOG_CAP && gold >= GUARD_DOG_GOLD;
  const hasDog = area === "homestead" && dogs.length > 0;
  const canOpen = active && (herd.length > 0 || hasDog || canBuyDog);
  const open = canOpen && mode === "open";

  const squares = useMemo(() => {
    const map = new Map<string, Standing>();
    for (const unit of herd) if (isPlaced(unit)) {
      const tx = area === "empire" ? (unit.mapTx as number) - FAR_FIELD_MAP_X : (unit.mapTx as number);
      if (tx >= 0) map.set(herdKey(tx, unit.mapTy as number), { kind: "animal", id: unit.id });
    }
    if (area === "homestead") for (const dog of dogs) map.set(herdKey(dog.tx, dog.ty), { kind: "dog", id: dog.id });
    return map;
  }, [herd, dogs, area]);

  const askAbout = useCallback(
    (unitId: string, action: Action) => {
      const asked = act(action, { after: lastAsked.current.get(unitId) });
      lastAsked.current.set(unitId, asked);
      const done = () => {
        if (lastAsked.current.get(unitId) === asked) lastAsked.current.delete(unitId);
      };
      void asked.then(done, done);
      return asked;
    },
    [act],
  );

  const onBuildTap = useCallback(
    (tile: Tile) => {
      if (!open) return;
      setNotice(null);
      const standing = squares.get(herdKey(tile.tx, tile.ty));
      const next: Carrying | null = carrying ?? (waiting[0] ? { kind: "animal", id: waiting[0].id } : null);
      if (standing && (next === null || (next.kind !== "new-dog" && standing.id === next.id))) {
        const asked = ++turn.current;
        const opened = closes.current;
        // A dog in hand still stands on its square until it is moved: tapping it again puts it back.
        if (next?.kind === "dog") {
          setCarrying(null);
          return;
        }
        setCarrying(standing);
        if (standing.kind === "animal") {
          void askAbout(standing.id, { action: "pick-up-animal", unitId: standing.id }).then((result) => {
            if (result.ok || opened !== closes.current) return;
            if (asked === turn.current) setCarrying(null);
            setNotice(result.message);
          });
        }
        return;
      }
      if (!next) return;
      const asked = ++turn.current;
      const opened = closes.current;
      setCarrying(null);
      const request: Action =
        next.kind === "animal"
          ? { action: "place-animal", unitId: next.id, tx: tile.tx, ty: tile.ty, area }
          : next.kind === "dog"
            ? { action: "move-dog", id: next.id, tx: tile.tx, ty: tile.ty }
            : { action: "buy-dog", tx: tile.tx, ty: tile.ty };
      setDownSound();
      if (next.kind !== "animal") petSound("dog");
      if (next.kind === "animal") sending.current.add(next.id);
      void (next.kind === "animal" ? askAbout(next.id, request) : act(request)).then((result) => {
        if (next.kind === "animal") sending.current.delete(next.id);
        if (result.ok || opened !== closes.current) return;
        if (asked === turn.current) setCarrying(next);
        setNotice(result.message);
      });
    },
    [open, squares, carrying, waiting, act, askAbout, area],
  );

  const inHand = carrying ?? (waiting[0] ? { kind: "animal" as const, id: waiting[0].id } : null);
  const inHandUnit = inHand?.kind === "animal" ? herd.find((unit) => unit.id === inHand.id) : undefined;

  let say: string;
  if (inHand?.kind === "new-dog") say = `Tap clear ground to buy a dog for ${GUARD_DOG_GOLD.toLocaleString()} Gold. It keeps animals within ${GUARD_DOG_RANGE} squares home at night, unless their pen is crowded.`;
  else if (inHand?.kind === "dog") say = "Tap clear ground to set your dog down.";
  else if (inHandUnit) say = `Tap clear ground to set down your ${noun(inHandUnit)}. Fence it in, or it may wander off at night.${waiting.length > 1 ? ` ${waiting.length} waiting.` : ""}`;
  else say = dogs.length > 0 ? "Tap an animal or your dog to pick it up and move it." : "Tap an animal to pick it up and move it.";

  const cancel = () => {
    closes.current += 1;
    setDismissed(new Set(sending.current));
    setMode("closed");
    setCarrying(null);
    setNotice(null);
  };
  const openBar = () => {
    setDismissed(new Set());
    setMode("open");
  };
  const carryNewDog = () => {
    turn.current += 1;
    setNotice(null);
    setCarrying({ kind: "new-dog" });
  };

  const controls = open && (
    <BuildBar label="Herd" problem={notice} say={say}>
      {canBuyDog && !inHand ? (
        <button type="button" className="sa-sheet-close" onClick={carryNewDog}>
          {`Dog (${GUARD_DOG_GOLD.toLocaleString()} Gold)`}
        </button>
      ) : null}
      <button type="button" className="sa-sheet-close" onClick={cancel}>
        Done
      </button>
    </BuildBar>
  );

  return {
    buildMode: open,
    cancel,
    onBuildTap,
    controls,
    open: active && (herd.length > 0 || hasDog) ? openBar : null,
    buyDog: active && canBuyDog ? () => {
      carryNewDog();
      openBar();
    } : null,
  };
}
