/**
 * Coalesces rapid tool taps into multi-unit requests. The first tap goes out alone at once so the optimistic patch
 * lands in the same frame as the press.
 */

import type { Action } from "./farm-actions";

export const ACTION_BATCH_WINDOW_MS = 200;

export const ACTION_BATCH_MAX_UNITS = 64;

export const BATCHABLE_ACTIONS = ["water", "collect"] as const;

export type BatchableAction = (typeof BATCHABLE_ACTIONS)[number];

export interface ActionBatchWindow {
  readonly kind: BatchableAction;
  readonly openedAtMs: number;
  readonly sent: readonly string[];
  readonly queued: readonly string[];
}

export interface CoalescedTap {
  /**
   * Returned rather than dropped so a caller whose timer never fired (a backgrounded tab throttles `setTimeout`)
   * still sends those taps instead of losing them.
   */
  readonly flush: Action | null;
  readonly send: Action | null;
  readonly window: ActionBatchWindow;
  readonly full: boolean;
}

export function isBatchWindowOpen(window: ActionBatchWindow, nowMs: number): boolean {
  return nowMs - window.openedAtMs < ACTION_BATCH_WINDOW_MS;
}

export function batchWindowRemainingMs(window: ActionBatchWindow, nowMs: number): number {
  return Math.max(0, window.openedAtMs + ACTION_BATCH_WINDOW_MS - nowMs);
}

export function actionForUnits(kind: BatchableAction, unitIds: readonly string[]): Action | null {
  if (unitIds.length === 0) return null;
  if (kind === "collect") return { action: "collect", unitIds: [...unitIds] };
  return unitIds.length > 1
    ? { action: "water", unitId: unitIds[0], unitIds: [...unitIds] }
    : { action: "water", unitId: unitIds[0] };
}

export function drainActionBatch(window: ActionBatchWindow): Action | null {
  return actionForUnits(window.kind, window.queued);
}

export function reopenActionBatch(
  kind: BatchableAction,
  unitIds: readonly string[],
  nowMs: number,
): ActionBatchWindow {
  return { kind, openedAtMs: nowMs, sent: [], queued: [...unitIds] };
}

/**
 * A tap at a unit already in the window (sent or queued) is the same gesture pressed twice, so it sends nothing
 * and changes nothing. `intentBusy` is the caller's answer to "is a request with this body's own intent already in
 * the air?" -- true, and the leading tap is queued instead of sent, since the in-flight guard would otherwise
 * refuse it outright.
 */
export function coalesceActionTap(
  window: ActionBatchWindow | null,
  kind: BatchableAction,
  unitId: string,
  nowMs: number,
  intentBusy = false,
): CoalescedTap {
  if (window === null || window.kind !== kind || !isBatchWindowOpen(window, nowMs)) {
    const stale = window !== null && window.kind === kind ? drainActionBatch(window) : null;
    const lead = intentBusy ? null : actionForUnits(kind, [unitId]);
    return {
      flush: stale,
      send: lead,
      window: {
        kind,
        openedAtMs: nowMs,
        sent: lead ? [unitId] : [],
        queued: lead ? [] : [unitId],
      },
      full: false,
    };
  }

  if (window.sent.includes(unitId) || window.queued.includes(unitId)) {
    return { flush: null, send: null, window, full: false };
  }

  const queued = [...window.queued, unitId];
  return {
    flush: null,
    send: null,
    window: { ...window, queued },
    full: queued.length >= ACTION_BATCH_MAX_UNITS,
  };
}
