"use client";

/** Sending farm actions: the guess shown at once, the request and its retries, what an answer changes on screen, taps batched into one request, and emptying the queue before sleeping or leaving. Lifted out of the farm screen as it was. */

import { type Dispatch, type SetStateAction, useCallback, useEffect, useRef } from "react";
import { type Action, intentOf, newIntentKey, purchaseCueText, unitsBeingCollected } from "@/lib/stackacres/farm-actions";
import { waitingSends } from "@/lib/stackacres/waiting-sends";
import { BATCH_FLUSH_ATTEMPTS, DEFAULT_RETRY_AFTER_SECONDS, REFUSAL_REPEAT_MS, type Replay, settleable } from "./farm-screen-shared";
import type { FarmActionResult } from "./farm-action-result";
import { createsStackAcresUnit, type FarmPredictContext, isOptimisticUnitId, predictedStoneSwing, predictedTreeSwing, predictLandSwing, predictStackAcresAction, unitIdsIn, withResolvedUnitIds } from "@/lib/stackacres/optimistic-actions";
import { queuedSwingIntent, queuedSwingTarget } from "@/lib/stackacres/swing-queue";
import { enrichedLine } from "@/lib/stackacres/soil-enrich";
import { swingFloatText } from "@/lib/stackacres/swing-preview";
import { type ClaimKey, type FarmFields, guessClaims, GuessClaims, isClaimOnUnit, type LayMode } from "@/lib/stackacres/pending-guesses";
import { actionToSend, canResend, isResend, retryIdentity, type SentAction, throttleSettlesAction } from "@/lib/stackacres/sent-actions";
import { sendActionWithRetry } from "@/lib/stackacres/action-retry";
import { cacheStackAcresView, type StackAcresResponse } from "./farm-response";
import { babySound, collectSound, goldSound, panelSound, refusedSound } from "@/lib/audio/stackacres-sfx";
import { levelUpLine, levelUpsBetween } from "@/lib/stackacres/skills";
import { isLivestock, isStackAcresCrop, rentalsReturnedLine } from "@/lib/stackacres/catalogue";
import { machineItemLabel } from "@/lib/stackacres/machine-items";
import { stackacresToolTierDef } from "@/lib/stackacres/equipment";
import { stackacresCutterDef } from "@/lib/stackacres/cutters";
import { HIRED_HAND_NAME, HIRED_HAND_QUIT, outOfSeedLine } from "@/lib/stackacres/hired-hand";
import { STARTER_SEED_CROP, starterSeedHint } from "@/lib/stackacres/starter-seeds";
import { STACKACRES_EQUIPMENT_DEFS } from "@/lib/stackacres/hoes";
import { COAT_WORDS, coatOf, isKeptAnimal, KIND_WORDS } from "@/lib/stackacres/bloodlines";
import { PLACE_WORDS } from "@/lib/stackacres/stud-and-fair";
import { WEAPON_LABELS } from "@/lib/stackacres/hunting";
import { isClearableSector } from "@/lib/stackacres/land-clearing";
import { sectorLabel } from "@/lib/stackacres/sectors";
import { GYM_STATIONS } from "@/lib/stackacres/fitness";
import { KEEPSAKE_CATALOGUE, NPC_GIFT_CATALOGUE } from "@/lib/stackacres/friendship";
import { ACTION_BATCH_WINDOW_MS, type ActionBatchWindow, actionForUnits, type BatchableAction, batchWindowRemainingMs, coalesceActionTap, reopenActionBatch } from "@/lib/stackacres/action-batch";
import { useBackgroundSaveFlush } from "./use-background-save-flush";
import { type StackAcresUnitSnapshot } from "@/lib/stackacres/units";
import { type LandedFish } from "./stackacres-catch-card";
import { type HuntStarted, type ShotOutcome } from "@/lib/stackacres/hunt-types";
import type { DayTally, DayTallyData } from "@/lib/stackacres/day-tally";
import { MACHINE_CATALOGUE } from "@/lib/stackacres/machines";
import { EMPIRE_BUILDINGS } from "@/lib/stackacres/empire-buildings";
import { type RayMood } from "@/lib/stackacres/ray-portrait";
import { type StackAcresWorldApi, type TapPoint } from "./world-contract";
import type { FarmStatePatch } from "@/lib/stackacres/optimistic-actions";
import type { RefObject } from "react";
import type { GiftDialogueState } from "./farm-screen-shared";

/** How many creates a tap on a made-up unit may wait for. Bounded, so a busy farm never holds a tap forever. */
const PROVISIONAL_WAIT_PASSES = 3;
const STILL_SAVING = "Still saving that one. Give it a moment.";
const STILL_SAVING_REFRESH_MS = 3000;

interface UseFarmActionsInput {
  offline: boolean;
  mountedRef: RefObject<boolean>;
  setOfflineNudge: Dispatch<SetStateAction<number>>;
  setError: Dispatch<SetStateAction<string | null>>;
  inFlightRef: RefObject<Set<string>>;
  tapAnchorRef: RefObject<TapPoint | null>;
  buildPredictContext: () => FarmPredictContext;
  worldRef: RefObject<StackAcresWorldApi | null>;
  heldGuessesRef: RefObject<GuessClaims>;
  layFarm: (fields: Partial<FarmFields>, mode: LayMode) => void;
  setLastCollect: Dispatch<SetStateAction<{ text: string; nonce: number; hint?: boolean; } | null>>;
  refresh: () => Promise<void>;
  farmFetch: (path: string, init?: RequestInit) => Promise<Response>;
  applyResponse: (data: Partial<StackAcresResponse>, own?: ReadonlySet<ClaimKey>, sameToo?: boolean) => boolean;
  skillXpSeenRef: RefObject<Readonly<Record<"farming" | "forestry" | "fishing" | "husbandry" | "hunting" | "fitness", number>> | null>;
  confirmedFarmRef: RefObject<Partial<Required<FarmStatePatch>>>;
  slotRef: RefObject<string | null>;
  dayTally: () => DayTally;
  noteFirstDaysActionRef: RefObject<(action: Action, harvest: readonly { item: string; quantity: number }[]) => void>;
  daySummaryOpenRef: RefObject<boolean>;
  setDaySummary: Dispatch<SetStateAction<DayTallyData | null>>;
  lastHarvestsRef: RefObject<Map<string, { crit: boolean; units: StackAcresUnitSnapshot[]; }>>;
  unitsRef: RefObject<StackAcresUnitSnapshot[]>;
  setCelebrate: Dispatch<SetStateAction<{ unitId: string; } | null>>;
  setPickedCutter: (update: "scythe" | "mower" | ((current: "scythe" | "mower" | null) => "scythe" | "mower" | null) | null) => void;
  setRayLine: Dispatch<SetStateAction<{ text: string; mood: RayMood; nonce: number; } | null>>;
  landedFishRef: RefObject<LandedFish | null>;
  beginHuntRef: RefObject<((started: HuntStarted) => void) | null>;
  settleHuntRef: RefObject<((attemptId: string, shot: ShotOutcome) => void) | null>;
  setGiftDialogue: Dispatch<SetStateAction<GiftDialogueState | null>>;
  actionsSentRef: RefObject<number>;
  unansweredRef: RefObject<Set<Promise<FarmActionResult>>>;
  batchWindowsRef: RefObject<Map<BatchableAction, { window: ActionBatchWindow; timer: number | null; }>>;
  flushSowRef: RefObject<() => void>;
  transitionInProgressRef: RefObject<boolean>;
  hasStarted: boolean;
  setPendingIntents: Dispatch<SetStateAction<ReadonlySet<string>>>;
}

export function useFarmActions({
  offline,
  mountedRef,
  setOfflineNudge,
  setError,
  inFlightRef,
  tapAnchorRef,
  buildPredictContext,
  worldRef,
  heldGuessesRef,
  layFarm,
  setLastCollect,
  refresh,
  farmFetch,
  applyResponse,
  skillXpSeenRef,
  confirmedFarmRef,
  slotRef,
  dayTally,
  noteFirstDaysActionRef,
  daySummaryOpenRef,
  setDaySummary,
  lastHarvestsRef,
  unitsRef,
  setCelebrate,
  setPickedCutter,
  setRayLine,
  landedFishRef,
  beginHuntRef,
  settleHuntRef,
  setGiftDialogue,
  actionsSentRef,
  unansweredRef,
  batchWindowsRef,
  flushSowRef,
  transitionInProgressRef,
  hasStarted,
  setPendingIntents,
}: UseFarmActionsInput) {
  /** Unit-creating requests still out. Until one lands, its crop has a made-up id the server would reject. */
  const handBlockedRef = useRef(false);
  const pendingUnitCreatesRef = useRef(new Set<Promise<unknown>>());
  const unitsFromLastCreateRef = useRef<StackAcresUnitSnapshot[] | null>(null);

  /** `body` with made-up unit ids replaced by the real ones, or null when one cannot be matched. What they were is
   *  read before the wait, because the response replaces the list. */
  const settleProvisionalTargets = useCallback(async (body: Action): Promise<Action | null> => {
    const provisional = unitIdsIn(body).filter(isOptimisticUnitId);
    if (provisional.length === 0) return body;
    const guesses = new Map(
      provisional.map((id) => [id, unitsRef.current.find((unit) => unit.id === id)] as const),
    );
    const knownBefore = new Set(
      unitsRef.current.filter((unit) => !isOptimisticUnitId(unit.id)).map((unit) => unit.id),
    );
    for (let pass = 0; pass < PROVISIONAL_WAIT_PASSES && pendingUnitCreatesRef.current.size > 0; pass += 1) {
      await Promise.allSettled([...pendingUnitCreatesRef.current]);
    }
    if (!mountedRef.current) return null;
    const landed = unitsFromLastCreateRef.current;
    if (!landed) return null;
    const arrived = landed.filter((unit) => !knownBefore.has(unit.id));
    const claimed = new Set<string>();
    const real = new Map<string, string>();
    for (const [id, guess] of guesses) {
      if (!guess) continue;
      const onSameBed =
        guess.soilSlot === null
          ? undefined
          : arrived.find(
              (unit) =>
                !claimed.has(unit.id) && unit.stock === guess.stock && unit.soilSlot === guess.soilSlot,
            );
      const match =
        onSameBed ?? arrived.find((unit) => !claimed.has(unit.id) && unit.stock === guess.stock);
      if (!match) continue;
      claimed.add(match.id);
      real.set(id, match.id);
    }
    return withResolvedUnitIds(body, (id) => (isOptimisticUnitId(id) ? real.get(id) ?? null : id));
  }, [mountedRef, unitsRef]);
  const swingTailsRef = useRef(new Map<string, Promise<void>>());
  const waitingRef = useRef(waitingSends());
  /** Numbers each queued swing, so swings at one target never share an in-flight mark or a retry key. */
  const swingSeqRef = useRef(0);
  // Keep the original in-flight intent for the drain, even when several orders share a button.
  const uncertainActionsRef = useRef(new Map<string, Replay>());
  const drainInProgressRef = useRef<Promise<boolean> | null>(null);
  /** A line across the top of the farm. The nonce makes the same words show again. */
  const markInFlight = useCallback((intent: string) => {
    inFlightRef.current.add(intent);
    setPendingIntents((prev) => {
      if (prev.has(intent)) return prev;
      const next = new Set(prev);
      next.add(intent);
      return next;
    });
  }, [inFlightRef, setPendingIntents]);
  const clearInFlight = useCallback((intent: string) => {
    inFlightRef.current.delete(intent);
    setPendingIntents((prev) => {
      if (!prev.has(intent)) return prev;
      const next = new Set(prev);
      next.delete(intent);
      return next;
    });
  }, [inFlightRef, setPendingIntents]);
  const settleGuess = useCallback(
    (keys: Iterable<ClaimKey>) => {
      const freed = heldGuessesRef.current.release(keys);
      if (freed.size > 0) layFarm(confirmedFarmRef.current, { base: "prev", keys: freed });
    },
    [layFarm, heldGuessesRef, confirmedFarmRef],
  );
  const toast = useCallback((text: string) => setLastCollect({ text, nonce: Date.now() }), [setLastCollect]);

  /** Answers what became of the action, for callers with something of their own to undo. */
  const performAction = useCallback(
    async (requested: Action, options?: { after?: Promise<unknown>; replay?: Replay }): Promise<FarmActionResult> => {
      if (offline || (typeof navigator !== "undefined" && !navigator.onLine)) {
        const message = "You are offline. Reconnect to save farm actions.";
        // The banner already says so. A red message on top of it covered the banner; a nudge shows the press was felt.
        if (mountedRef.current) {
          if (offline) setOfflineNudge((count) => count + 1);
          else setError(message);
        }
        return { ok: false, message };
      }
      // Show the guess before the first await. Only the request waits for a sowing or a bed still in the air.
      const provisional = unitIdsIn(requested).some(isOptimisticUnitId);
      // Swings at one target queue rather than drop (lib/stackacres/swing-queue.ts).
      const swingTarget = options?.replay ? null : queuedSwingTarget(requested);
      const swingAhead = swingTarget ? swingTailsRef.current.get(swingTarget) : undefined;
      const waits = provisional || options?.after !== undefined || swingAhead !== undefined;
      // Any other second press at something already being asked about is a duplicate.
      const pressIntent = options?.replay
        ? options.replay.intent
        : swingTarget ? queuedSwingIntent(swingTarget, ++swingSeqRef.current) : intentOf(requested);
      if (inFlightRef.current.has(pressIntent)) {
        return { ok: false, message: "That is already on its way." };
      }
      setError(null);
      // Where this tap was. By the time a harvest is answered the player may be on the next bed.
      const pickedAt = tapAnchorRef.current;
      // Assume the server says yes. The guess is held until this action lets go in `finally`, which also undoes it on
      // a refusal.
      const guessedFrom = buildPredictContext();
      // A refresh may already include the goods and debit. Never preview them again on replay.
      const purchaseCue = purchaseCueText(requested);
      let retryId = retryIdentity(pressIntent, requested);
      const previous = options?.replay?.sent ?? uncertainActionsRef.current.get(retryId)?.sent;
      const repeatPurchase = purchaseCue && previous && isResend(previous, requested, Date.now());
      const patch = repeatPurchase ? null : predictStackAcresAction(requested, guessedFrom);
      const optimisticApplied = patch !== null;
      if (swingAhead && !patch) {
        tapAnchorRef.current = null;
        return { ok: false, message: "There is nothing left to swing at." };
      }
      markInFlight(pressIntent);
      const swingGate = swingTarget ? settleable() : null;
      if (swingTarget && swingGate) swingTailsRef.current.set(swingTarget, swingGate.promise);
      if (patch && (requested.action === "chop-tree" || requested.action === "mine-stone")) {
        const tree = requested.action === "chop-tree";
        const swing = tree ? predictedTreeSwing(requested.nodeId, guessedFrom) : predictedStoneSwing(requested.nodeId, guessedFrom);
        if (swing) {
          if (tapAnchorRef.current) worldRef.current?.floatAt(tapAnchorRef.current, swingFloatText(swing), "gain");
          worldRef.current?.swingHit(tree ? `tree:${requested.nodeId}` : requested.nodeId, swing.left, swing.total, swing.item);
        }
      }
      const landSwing = patch ? predictLandSwing(requested, guessedFrom) : null;
      if (landSwing && requested.action === "work-land" && landSwing.item) {
        const item = landSwing.item === "stone" ? "stone" : "wood";
        if (tapAnchorRef.current && landSwing.quantity > 0) {
          const left = landSwing.cleared ? "Down!" : `${landSwing.swingsLeft} ${landSwing.swingsLeft === 1 ? "swing" : "swings"} left`;
          worldRef.current?.floatAt(tapAnchorRef.current, `+${landSwing.quantity} ${item === "stone" ? "Stone" : "Wood"} · ${left}`, "gain");
        }
        worldRef.current?.swingHit(`land:${requested.obstacleId}`, landSwing.left, landSwing.total, item);
      }
      const guessed = patch ? guessClaims(guessedFrom, patch) : [];
      // A made-up crop is already held by its own sowing; holding it here too would leave it standing beside the real
      // one.
      const ownClaims = new Set(
        createsStackAcresUnit(requested) ? guessed : guessed.filter((key) => !isClaimOnUnit(key, isOptimisticUnitId)),
      );
      heldGuessesRef.current.claim(ownClaims);
      if (patch) layFarm(patch, { base: "prev", keys: new Set(guessed) });
      const createGate = createsStackAcresUnit(requested) ? settleable() : null;
      if (createGate) pendingUnitCreatesRef.current.add(createGate.promise);
      let body: Action = requested;
      let intent = pressIntent;
      // False when the real target is another request's, whose in-flight mark this must not clear.
      let ownsIntent = true;
      // Set only once the outcome is known. Until then the key survives, so the next press is a retry. A resolved
      // `fetch` is not enough: the body may not parse.
      let answered = false;
      // The farm's answer is in hand. Anything thrown after this is our own handling of it, not the connection.
      let heard = false;
      let sent: SentAction<Action> | undefined;
      try {
        // A crop sent before its bed can fall back to another bed. Page teardown may release other queued actions.
        if (options?.after) {
          if (requested.action === "stock") await options.after;
          else await waitingRef.current.after(options.after);
        }
        if (swingAhead) await waitingRef.current.after(swingAhead);
        if (provisional) {
          const resolved = await settleProvisionalTargets(requested);
          if (!resolved) {
            // The crop it was aimed at never went in. The guess goes back in
            // `finally`; re-read too, for anything the sowing left behind.
            if (optimisticApplied) window.setTimeout(() => void refresh(), 0);
            const notYet = "That one is not in the ground yet. Give it a second.";
            if (mountedRef.current) setError(notYet);
            return { ok: false, message: notYet };
          }
          body = resolved;
          clearInFlight(pressIntent);
          intent = intentOf(body);
          retryId = retryIdentity(intent, body);
          if (inFlightRef.current.has(intent)) {
            ownsIntent = false;
            return { ok: false, message: "That is already on its way." };
          }
          markInFlight(intent);
          // The sowing's answer swapped in the real crop, undoing the guess above, so guess again for just the
          // touched units.
          const landed = unitsFromLastCreateRef.current;
          const carriedFrom = landed ? { ...guessedFrom, units: landed } : null;
          const carried = optimisticApplied && carriedFrom ? predictStackAcresAction(body, carriedFrom) : null;
          if (carriedFrom && carried?.units) {
            const moved = guessClaims(carriedFrom, { units: carried.units });
            for (const key of moved) ownClaims.add(key);
            heldGuessesRef.current.claim(moved);
            layFarm({ units: carried.units }, { base: "prev", keys: new Set(moved) });
          }
        }
        // A key held from an attempt that never came back makes this a retry; otherwise this is a new intent.
        const held = uncertainActionsRef.current.get(retryId)?.sent;
        sent = options?.replay?.sent ?? actionToSend(held, body, newIntentKey, Date.now());
        const { key } = sent;
        const { response, data, attempts } = await sendActionWithRetry<Partial<StackAcresResponse>>(
          (attempt, signal) =>
            farmFetch("/api/stackacres/actions", {
              method: "POST",
              cache: "no-store",
              keepalive: true,
              signal,
              headers: { "Content-Type": "application/json", "X-Action-Attempt": String(attempt) },
              body: JSON.stringify({ ...body, key }),
            }),
          {
            onStillSaving: () => {
              if (sent && !sent.stillSaving) sent = { ...sent, stillSaving: true };
            },
          },
        );
        if (response.status === 429) {
          answered = throttleSettlesAction(sent, options?.replay?.sent ?? held, attempts);
          if (waits || (!answered && !options?.replay)) window.setTimeout(() => void refresh(), 0);
          const header = Number(response.headers.get("Retry-After"));
          const seconds = Number.isFinite(header) && header > 0 ? header : DEFAULT_RETRY_AFTER_SECONDS;
          const tooFast = `Too many taps. Give it ${seconds}s.`;
          if (mountedRef.current) setError(tooFast);
          return { ok: false, message: tooFast };
        }
        if (response.status === 401) {
          answered = true;
          window.location.reload();
          return { ok: false, message: "Your pass expired. Reloading." };
        }
        // Not an answer yet: this farm was read before the first request finished. The key is kept, so the same
        // press asks after it again instead of buying a second one.
        if (response.ok && data.stillSaving) {
          applyResponse(data, ownClaims);
          window.setTimeout(() => void refresh(), STILL_SAVING_REFRESH_MS);
          if (mountedRef.current) setError(STILL_SAVING);
          return { ok: false, message: STILL_SAVING, unanswered: true };
        }
        answered = true;
        heard = true;
        if (!mountedRef.current) return { ok: false, message: "Left the farm." };
        if (!response.ok) {
          refusedSound();
          // Nothing was written. The refusal carries the true round, so paint it.
          applyResponse(
            {
              ...(data.round ? { units: data.round.units, revision: data.round.revision } : {}),
              ...(data.profile ? { profile: data.profile } : {}),
            },
            ownClaims,
          );
          if (!data.round) {
            setError(data.error ?? "That did not go through.");
          } else if (body.action === "collect") {
            setLastCollect(null);
          }
          // Re-read: a refused bed or fence may already stand on the server, and a 500 can mean part of it was saved.
          const stockOrOrder = body.action === "restaurant-stock" || body.action === "pass-contract" || body.action === "fulfill-contract";
          if (optimisticApplied || waits || response.status >= 500 || stockOrOrder) {
            window.setTimeout(() => void refresh(), 0);
          }
          // A banner already says it when the refusal came without a farm to paint.
          return { ok: false, message: data.error ?? "That did not go through.", unsaid: Boolean(data.round && data.error) };
        }
        // Only a confirmed purchase gets a receipt, including when its first reply was lost.
        if (purchaseCue) toast(purchaseCue);
        const levelUps = data.skills && skillXpSeenRef.current ? levelUpsBetween(skillXpSeenRef.current, data.skills) : [];
        const confirmedBefore = confirmedFarmRef.current.units ?? [];
        const goldBefore = confirmedFarmRef.current.profile?.goldBalance;
        const seedsBefore = confirmedFarmRef.current.seedStock;
        if (applyResponse(data, ownClaims)) {
          if (slotRef.current !== null) cacheStackAcresView(data, slotRef.current);
          const planting = (body.action === "stock" && body.stock === STARTER_SEED_CROP) || data.replanted;
          if (planting && seedsBefore && data.seedStock && !guessedFrom.machines.some((machine) => machine.kind === "counter")) {
            const hint = starterSeedHint(seedsBefore, data.seedStock);
            if (hint) setLastCollect({ text: hint, nonce: Date.now(), hint: true });
          }
          const moved = data.profile && goldBefore !== undefined ? data.profile.goldBalance - goldBefore : 0;
          if (moved > 0) dayTally().add({ earned: moved });
          else {
            const built = body.action === "place-machine" ? MACHINE_CATALOGUE[body.kind].label : body.action === "buy-building" ? EMPIRE_BUILDINGS[body.kind].label : null;
            if (built) dayTally().add({ built: [built], invested: -moved });
            else if (moved < 0) dayTally().add({ spent: -moved });
          }
        }
        noteFirstDaysActionRef.current(body, data.harvest?.tally ?? []);
        if (body.action === "water") {
          const beforeById = new Map(confirmedBefore.map((unit) => [unit.id, unit]));
          const actuallyWatered = (data.units ?? []).filter(
            (unit) => isStackAcresCrop(unit.stock) && !beforeById.get(unit.id)?.isWatered && unit.isWatered,
          );
          if (actuallyWatered.length > 0) dayTally().add({ watered: new Set(actuallyWatered.map((unit) => unit.id)).size });
        }
        if (body.action === "settle-rent" && data.rentPaid) {
          toast(`Rent deposited · +${data.rentPaid.toLocaleString()} Gold`);
        }
        if (daySummaryOpenRef.current) setDaySummary(dayTally().get());
        // What a tap on the just-made crop will match its provisional id
        // against, recorded before React has committed the list above.
        if (createGate && data.units) unitsFromLastCreateRef.current = data.units;
        const anchor = tapAnchorRef.current;
        if ((body.action === "collect" || body.action === "replant") && data.harvest) {
          const { harvest } = data;
          const single = body.action === "collect" && body.unitIds?.length === 1 ? body.unitIds[0] : null;
          if (body.action === "collect" && single) {
            lastHarvestsRef.current.set(single, { crit: harvest.crit, units: data.units ?? [] });
          }
          const landed = harvest.tally.filter((line) => line.quantity > 0);
          if (pickedAt && landed.length > 0) {
            worldRef.current?.floatAt({ x: pickedAt.x, y: pickedAt.y + 16 }, landed.map((line) => `+${machineItemLabel(line.item, line.quantity)}`).join(" · "), "gain");
          }
          const sounded = single ? undefined : unitsRef.current.find((candidate) => candidate.state === "ready");
          if (sounded) collectSound(sounded.stock);
          if (body.action === "collect" && single) setCelebrate({ unitId: single });
          // `1 + critBonus`: the label reads as a total.
          if (body.action === "collect" && single && harvest.crit && harvest.critBonus.length > 0) {
            const total = harvest.tally.reduce((sum, line) => sum + line.quantity, 0);
            const bonus = harvest.critBonus.reduce((sum, line) => sum + line.quantity, 0);
            worldRef.current?.celebrateCrit(single, total > bonus ? total / (total - bonus) : 1 + bonus);
          }
          const taken = body.action === "collect" ? new Set(body.unitIds ?? []) : null;
          const returned = taken ? guessedFrom.units.filter((unit) => taken.has(unit.id) && isLivestock(unit.stock) && !unit.permanent) : [];
          const goodbye = rentalsReturnedLine(returned.map((unit) => unit.stock));
          const cared = harvest.careBonus > 0 ? `Well cared for: +${harvest.careBonus} produce` : null;
          const fed = enrichedLine(taken ? guessedFrom.units.filter((unit) => taken.has(unit.id) && unit.soilSlot !== null).map((unit) => unit.stock) : []);
          if (fed) setLastCollect({ text: [cared, goodbye, fed].filter(Boolean).join(". "), hint: true, nonce: Date.now() });
          else if (cared || goodbye) toast([cared, goodbye].filter(Boolean).join(". "));
          if (body.action === "replant" && data.replanted === false) {
            setError(data.replantError ?? "Harvested, but the bed needs replanting.");
          }
        }
        if (body.action === "pay-upkeep" && data.upkeepCharged) {
          toast(`Land upkeep paid: ${data.upkeepCharged.toLocaleString()} Gold. Open land is charged once each real day you play.`);
        }
        if (body.action === "upgrade-tool" && data.upgraded) {
          goldSound();
          setLastCollect({
            text: `${stackacresToolTierDef(data.upgraded.to).label} in hand`,
            nonce: Date.now(),
          });
        }
        if (body.action === "buy-cutter" && data.boughtCutter) {
          goldSound();
          setPickedCutter(data.boughtCutter);
          setLastCollect({
            text: `${stackacresCutterDef(data.boughtCutter).label} in hand`,
            nonce: Date.now(),
          });
        }
        if (body.action === "hire-hand" && data.hiredHand) {
          handBlockedRef.current = false;
          goldSound();
          toast(`${HIRED_HAND_NAME} is on the farm. He waters, picks and replants your beds while your farm is open.`);
        }
        if (body.action === "hand-chores" && data.handChores) {
          const chores = data.handChores;
          dayTally().add({ watered: chores.watered.length });
          if (chores.quit) toast(HIRED_HAND_QUIT);
          else {
            const bare = outOfSeedLine(chores.outOfSeed);
            const warn = chores.blocked && !handBlockedRef.current;
            if (chores.blocked !== undefined) handBlockedRef.current = chores.blocked;
            const said = [
              bare,
              warn ? "Earl can’t reach every bed. Leave a gap in the fence or move an obstacle." : null,
              chores.wagePaid > 0 ? `Paid ${HIRED_HAND_NAME} ${chores.wagePaid} Gold for this farm day` : null,
            ].filter((line) => line !== null);
            if (said.length > 0) setLastCollect({ text: said.join(" "), hint: bare !== null || !!warn, nonce: Date.now() });
          }
          worldRef.current?.handChores([
            ...chores.watered.map((unitId) => ({ unitId, slot: chores.slots?.[unitId], kind: "water" as const })),
            ...chores.harvested.map((unitId) => ({ unitId, slot: chores.slots?.[unitId], kind: "harvest" as const })),
          ]);
        }
        if (body.action === "buy-equipment" && data.boughtEquipment) {
          goldSound();
          setLastCollect({
            text: STACKACRES_EQUIPMENT_DEFS[data.boughtEquipment].tool === "can"
              ? "A better can. It holds more water. Hold still to pour a whole row."
              : "A better hoe. It works more beds with each press.",
            nonce: Date.now(),
          });
        }
        // The board shows the item, destination and reward together. A second toast covers it on phones.
        if (body.action === "fulfill-contract" && data.contractReward) goldSound();
        if ((body.action === "feed" || body.action === "feed-pen") && data.fed) {
          toast(data.fed.toast);
        }
        // A tend pays no Gold and needs no toast of its own -- the card
        // settles under the finger. Ray's care gift does, though: it is the
        // one thing about the barn routine the player would otherwise never
        // see happen, and it happens exactly three times in a farm's life.
        const careGift = body.action === "care" ? data.cared?.gift : body.action === "settle-herd" ? data.herdSettled?.gift : null;
        if (careGift) setRayLine({ text: careGift.line, mood: "happy", nonce: Date.now() });
        if (body.action === "enter-fair" && data.shown) {
          goldSound();
          toast(`${data.shown.name}: ${PLACE_WORDS[data.shown.place].toLowerCase()} at the farm fair`);
        }
        if ((body.action === "pair-animals" || body.action === "visit-stud") && data.paired) {
          const { names, days } = data.paired;
          goldSound();
          toast(`${names[0]} is expecting, in ${days} farm days`);
        }
        if (body.action === "welcome-young" && data.born) {
          const { unitId } = data.born;
          const baby = data.herd?.animals.find((animal) => animal.unitId === unitId);
          const coat = baby ? coatOf(baby.coat) : "plain";
          if (baby && isKeptAnimal(baby.stock)) {
            babySound(baby.stock);
            toast(`A new ${KIND_WORDS[baby.stock].young}!${coat === "plain" ? "" : ` And a ${COAT_WORDS[coat].toLowerCase()} coat!`} Tap it in Animals to name it`);
          }
        }
        if (body.action === "settle-herd" && data.herdSettled) {
          const { unitIds, tended } = data.herdSettled;
          toast(`${unitIds.length} settled${tended > 0 ? ` · ${tended} looked after today` : ""}`);
        }
        if (body.action === "catch-fish" && data.fishCaught) {
          landedFishRef.current = data.fishCaught;
        }
        // A hunt moves no Gold either. `start-hunt` says whose trail it is and the map plays the hunt against exactly
        // that; `take-shot` says how the arrows were settled.
        if (body.action === "start-hunt" && data.huntStarted) beginHuntRef.current?.(data.huntStarted);
        if (body.action === "take-shot" && data.shot) settleHuntRef.current?.(body.attemptId, data.shot);
        if (body.action === "buy-hunting-weapon" && data.boughtWeapon) {
          goldSound();
          toast(`${WEAPON_LABELS[data.boughtWeapon]} bought.`);
        }
        if (body.action === "buy-hunting-tag" && data.boughtTag) {
          goldSound();
          toast("Hunting Tag bought.");
        }
        if (data.landCleared) {
          const { sectorOpened, ground } = data.landCleared;
          if (sectorOpened && isClearableSector(ground)) toast(`${sectorLabel(ground)} is yours!`);
        }
        if (body.action === "work-out" && data.workedOut && anchor) {
          const def = GYM_STATIONS[data.workedOut.station];
          worldRef.current?.gymSession(data.workedOut.station);
          worldRef.current?.floatAt(anchor, `+${data.workedOut.xp} Fitness · -${def.energy} energy`, "gain");
          if (data.workedOut.leveledUp) toast(`Fitness is now level ${data.workedOut.level}. Hard work wears you out less.`);
        }
        if (body.action === "give-gift" && data.gift) {
          const { item } = body;
          const { gift } = data;
          // The farmer may have closed this card and started talking to someone else.
          setGiftDialogue((prev) => (prev?.npc === gift.npc ? { phase: "result", item, ...gift } : prev));
          if (data.gift.outcome === "gifted") {
            panelSound();
            if (anchor) worldRef.current?.floatAt(anchor, "🎁", "gain");
            worldRef.current?.emote(body.npc, "heart");
          }
          if (data.gift.grantedKeepsake) {
            const keepsake = KEEPSAKE_CATALOGUE[data.gift.grantedKeepsake];
            goldSound();
            setLastCollect({
              text: `${keepsake.icon} ${NPC_GIFT_CATALOGUE[data.gift.npc].label} gives you their ${keepsake.label}`,
              nonce: Date.now(),
            });
          }
        }
        if (levelUps.length > 0) toast(levelUpLine(levelUps[0]));
        return { ok: true, reward: data.contractReward, groceryPaid: data.groceryPaid, groceryToLoan: data.groceryToLoan, restaurantPaid: data.restaurantPaid, loungePaid: data.loungePaid, shipped: data.shipped, siloLine: data.silo?.line ?? undefined };
      } catch (error) {
        window.setTimeout(() => void refresh(), 0);
        if (heard) {
          // Reported as what it is. Called "unanswered", the next press would have asked for the same thing again.
          console.error("StackAcres: handling a farm answer failed", error);
          const unshown = "Something went wrong showing that. Your farm is refreshing.";
          if (mountedRef.current) setError(unshown);
          return { ok: false, message: unshown };
        }
        const unreachable = "Could not reach the farm. Check your connection.";
        if (mountedRef.current) setError(unreachable);
        return { ok: false, message: unreachable, unanswered: Boolean(sent) };
      } finally {
        // Lets go of the guess. After a success this changes nothing (its
        // answer is already on screen); otherwise it puts back what the last
        // accepted answer had.
        settleGuess(ownClaims);
        if (createGate) {
          pendingUnitCreatesRef.current.delete(createGate.promise);
          createGate.settle();
        }
        if (swingTarget && swingGate) {
          swingGate.settle();
          if (swingTailsRef.current.get(swingTarget) === swingGate.promise) swingTailsRef.current.delete(swingTarget);
        }
        if (ownsIntent) clearInFlight(intent);
        // Queued swings have distinct intents, so only a drain can retry one.
        if (answered) uncertainActionsRef.current.delete(retryId);
        else if (sent) uncertainActionsRef.current.set(retryId, { intent, sent });
        tapAnchorRef.current = null;
      }
    },
    [offline, swingTailsRef, swingSeqRef, inFlightRef, setError, tapAnchorRef, buildPredictContext, markInFlight, heldGuessesRef, layFarm, toast, pendingUnitCreatesRef, mountedRef, setOfflineNudge, worldRef, skillXpSeenRef, confirmedFarmRef, applyResponse, noteFirstDaysActionRef, daySummaryOpenRef, setDaySummary, dayTally, unitsFromLastCreateRef, setRayLine, beginHuntRef, settleHuntRef, settleProvisionalTargets, clearInFlight, refresh, farmFetch, setLastCollect, slotRef, unitsRef, setCelebrate, lastHarvestsRef, setPickedCutter, landedFishRef, setGiftDialogue, uncertainActionsRef, settleGuess]
  );

  const act = useCallback((body: Action, options?: { after?: Promise<unknown>; replay?: Replay }) => {
    actionsSentRef.current += 1;
    const pending = performAction(body, options);
    unansweredRef.current.add(pending);
    void pending.then(() => unansweredRef.current.delete(pending), () => unansweredRef.current.delete(pending));
    return pending;
  }, [actionsSentRef, performAction, unansweredRef]);

  const lastRefusal = useRef({ text: "", at: 0 });
  /** For a tap that shows nothing of its own when the farm says no: the reason, where it was tapped or as a notice. */
  const ask = useCallback((body: Action, options?: { after?: Promise<unknown> }) => {
    const at = tapAnchorRef.current;
    void act(body, options).then((result) => {
      if (result.ok || !result.unsaid) return;
      const said = lastRefusal.current;
      const now = Date.now();
      if (said.text === result.message && now - said.at < REFUSAL_REPEAT_MS) return;
      lastRefusal.current = { text: result.message, at: now };
      if (at) worldRef.current?.floatAt(at, result.message, "deny");
      else setLastCollect({ text: result.message, nonce: now });
    });
  }, [act, setLastCollect, tapAnchorRef, worldRef]);

  const flushBatchRef = useRef<(kind: BatchableAction, attempt: number) => void>(() => undefined);

  const flushBatch = useCallback(
    (kind: BatchableAction, attempt: number): void => {
      const entry = batchWindowsRef.current.get(kind);
      if (!entry) return;
      if (entry.timer !== null) window.clearTimeout(entry.timer);
      batchWindowsRef.current.delete(kind);
      const collecting = kind === "collect" ? unitsBeingCollected(inFlightRef.current) : null;
      const body = actionForUnits(
        kind,
        collecting ? entry.window.queued.filter((id) => !collecting.has(id)) : entry.window.queued,
      );
      if (!body) return;
      // The same request can still be out. Waiting a window beats these taps being refused as duplicates.
      if (inFlightRef.current.has(intentOf(body)) && attempt < BATCH_FLUSH_ATTEMPTS) {
        const reopened = reopenActionBatch(kind, entry.window.queued, Date.now());
        batchWindowsRef.current.set(kind, {
          window: reopened,
          timer: window.setTimeout(() => flushBatchRef.current(kind, attempt + 1), ACTION_BATCH_WINDOW_MS),
        });
        return;
      }
      void act(body);
    },
    [act, batchWindowsRef, inFlightRef]
  );

  useEffect(() => {
    flushBatchRef.current = flushBatch;
  }, [flushBatch]);

  /** The first press goes out at once; presses within the window after it ride one plural request. */
  const tapBatched = useCallback(
    (kind: BatchableAction, unitId: string): void => {
      if (kind === "collect" && unitsBeingCollected(inFlightRef.current).has(unitId)) return;
      const open = batchWindowsRef.current.get(kind);
      if (open?.timer != null) window.clearTimeout(open.timer);
      const tap = coalesceActionTap(open?.window ?? null, kind, unitId, Date.now());
      if (tap.flush) void act(tap.flush);
      if (tap.send) void act(tap.send);
      if (tap.full) {
        batchWindowsRef.current.set(kind, { window: tap.window, timer: null });
        flushBatchRef.current(kind, 0);
        return;
      }
      const timer =
        tap.window.queued.length > 0
          ? window.setTimeout(
              () => flushBatchRef.current(kind, 0),
              batchWindowRemainingMs(tap.window, Date.now()),
            )
          : null;
      batchWindowsRef.current.set(kind, { window: tap.window, timer });
    },
    [act, batchWindowsRef, inFlightRef]
  );

  const flushFarmQueues = useCallback(() => {
    flushSowRef.current();
    for (const kind of [...batchWindowsRef.current.keys()]) flushBatchRef.current(kind, BATCH_FLUSH_ATTEMPTS);
  }, [batchWindowsRef, flushSowRef]);

  useEffect(() => () => flushFarmQueues(), [flushFarmQueues]);

  const drainFarm = useCallback(() => {
    // Resume, sleep and leave can overlap: share the outcome, so two events never retry the same uncertain intent.
    if (drainInProgressRef.current) return drainInProgressRef.current;
    const drain = async () => {
      do {
        flushFarmQueues();
        await Promise.all([...unansweredRef.current]);
      } while (unansweredRef.current.size || batchWindowsRef.current.size);
      // A lost reply may already be committed. Retry the same intent key before
      // leaving, so a false rollback does not become the last thing the player sees.
      // A confirmed refusal settles it too. A rate-limited replay still needs an answer.
      let expired = false;
      for (const [retryId, replay] of [...uncertainActionsRef.current]) {
        // A press may have settled this order while another was being replayed.
        if (uncertainActionsRef.current.get(retryId) !== replay) continue;
        if (canResend(replay.sent, Date.now())) await act(replay.sent.body, { replay });
        else {
          uncertainActionsRef.current.delete(retryId);
          expired = true;
        }
      }
      if (uncertainActionsRef.current.size) {
        await refresh();
        const saving = [...uncertainActionsRef.current.values()].every(({ sent }) => sent.stillSaving);
        setError(saving ? STILL_SAVING : "Some farm actions could not be confirmed. Check your connection and try again.");
        return false;
      }
      if (expired) await refresh();
      return true;
    };
    const pending = drain();
    drainInProgressRef.current = pending;
    const clear = () => { drainInProgressRef.current = null; };
    void pending.then(clear, clear);
    return pending;
  }, [act, batchWindowsRef, drainInProgressRef, flushFarmQueues, refresh, setError, unansweredRef, uncertainActionsRef]);

  useEffect(() => {
    const onVisibility = () => {
      if (document.visibilityState === "hidden") flushFarmQueues();
      else if (!transitionInProgressRef.current) void drainFarm();
    };
    const onPageHide = (event: PageTransitionEvent) => {
      flushFarmQueues();
      // A cached page can come back and send these in their turn. A destroyed one cannot.
      if (!event.persisted) waitingRef.current.sendNow();
    };
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pagehide", onPageHide);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pagehide", onPageHide);
    };
  }, [drainFarm, flushFarmQueues, transitionInProgressRef]);

  useBackgroundSaveFlush(hasStarted, flushFarmQueues);

  return { drainFarm, act, ask, tapBatched };
}
