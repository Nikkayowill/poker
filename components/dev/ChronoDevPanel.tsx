"use client";

import { useActionState, useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import type { ChronoDeloreanStatus } from "@/lib/dev/chrono-delorean-types";
import {
  getChronoSimulatableGame,
  resetChronoTimeScale,
  setChronoTimeScale,
  type ChronoSimulatableGame,
} from "@/lib/dev/chrono-simulation-engine";

const CONTROL_URL = "/api/dev/chrono-delorean";

const ADVANCE_PRESETS: Readonly<Record<string, number>> = {
  "advance-1h": 60 * 60 * 1000,
  "advance-6h": 6 * 60 * 60 * 1000,
  "advance-1d": 24 * 60 * 60 * 1000,
  "advance-1w": 7 * 24 * 60 * 60 * 1000,
  "rewind-1d": -24 * 60 * 60 * 1000,
};

const LOOP_VISUAL_TIME_SCALE = 40;

const LOOP_STEP_MS = 24 * 60 * 60 * 1000;
const LOOP_TICK_INTERVAL_MS = 700;

interface ChronoActionState {
  status: ChronoDeloreanStatus | null;
  error: string | null;
}

const INITIAL_ACTION_STATE: ChronoActionState = { status: null, error: null };

async function postChronoOp(body: Record<string, unknown>): Promise<ChronoActionState> {
  try {
    const response = await fetch(CONTROL_URL, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    const payload: unknown = await response.json().catch(() => null);
    if (!response.ok) {
      const message =
        payload && typeof payload === "object" && "error" in payload &&
        typeof (payload as { error?: unknown }).error === "string"
          ? (payload as { error: string }).error
          : `Request failed (${response.status}).`;
      return { status: null, error: message };
    }
    return { status: payload as ChronoDeloreanStatus, error: null };
  } catch {
    return { status: null, error: "Could not reach the Chrono-DeLorean control route." };
  }
}

async function runChronoAction(formData: FormData): Promise<ChronoActionState> {
  const op = formData.get("op");
  if (typeof op !== "string") return { status: null, error: "No operation submitted." };

  if (op === "reset") return postChronoOp({ op: "reset" });

  if (op === "set-absolute") {
    const raw = formData.get("datetime");
    if (typeof raw !== "string" || raw.length === 0) {
      return { status: null, error: "Pick a date and time first." };
    }
    const target = new Date(raw).getTime();
    if (!Number.isFinite(target)) return { status: null, error: "That is not a valid date." };
    return postChronoOp({ op: "set", offsetMs: Math.round(target - Date.now()) });
  }

  const deltaMs = ADVANCE_PRESETS[op];
  if (deltaMs === undefined) return { status: null, error: `Unknown operation "${op}".` };
  return postChronoOp({ op: "advance", deltaMs });
}

function formatOffset(offsetMs: number): string {
  if (offsetMs === 0) return "real time";
  const sign = offsetMs > 0 ? "+" : "-";
  const abs = Math.abs(offsetMs);
  const days = Math.floor(abs / 86_400_000);
  const hours = Math.floor((abs % 86_400_000) / 3_600_000);
  const minutes = Math.floor((abs % 3_600_000) / 60_000);
  const parts = [days && `${days}d`, hours && `${hours}h`, minutes && `${minutes}m`].filter(
    (part): part is string => Boolean(part),
  );
  return `${sign}${parts.length > 0 ? parts.join(" ") : "<1m"}`;
}

/**
 * Dev-only panel for moving a farm's simulated clock. Renders null unless NODE_ENV and
 * NEXT_PUBLIC_CHRONO_DELOREAN_ENABLED allow it.
 */
export function ChronoDevPanel() {
  const enabled =
    process.env.NODE_ENV !== "production" &&
    process.env.NEXT_PUBLIC_CHRONO_DELOREAN_ENABLED === "1";

  const [minimized, setMinimized] = useState(true);
  const [status, setStatus] = useState<ChronoDeloreanStatus | null>(null);
  const [pollError, setPollError] = useState<string | null>(null);
  const [looping, setLooping] = useState(false);
  const [daysToRun, setDaysToRun] = useState(7);
  const loopRemainingRef = useRef(0);

  const performChronoAction = useCallback(
    async (_previous: ChronoActionState, formData: FormData): Promise<ChronoActionState> => {
      const result = await runChronoAction(formData);
      if (result.status) setStatus(result.status);
      return result;
    },
    [],
  );

  const [actionState, formAction, isActionPending] = useActionState(
    performChronoAction,
    INITIAL_ACTION_STATE,
  );

  const refreshStatus = useCallback(async () => {
    try {
      const response = await fetch(CONTROL_URL, { cache: "no-store" });
      if (!response.ok) {
        setPollError(response.status === 404 ? "Not available (env or admin gate)." : `HTTP ${response.status}`);
        setStatus(null);
        return;
      }
      const payload = (await response.json()) as ChronoDeloreanStatus;
      setStatus(payload);
      setPollError(null);
    } catch {
      setPollError("Could not reach the Chrono-DeLorean control route.");
    }
  }, []);

  useEffect(() => {
    if (!enabled) return;
    const kick = window.setTimeout(() => void refreshStatus(), 0);
    const timer = window.setInterval(() => void refreshStatus(), 4000);
    return () => {
      window.clearTimeout(kick);
      window.clearInterval(timer);
    };
  }, [enabled, refreshStatus]);

  useEffect(() => {
    if (!looping) return;

    let cancelled = false;
    const game: ChronoSimulatableGame | null = getChronoSimulatableGame();
    if (game) setChronoTimeScale(game, LOOP_VISUAL_TIME_SCALE);

    const timer = window.setInterval(() => {
      if (cancelled) return;
      if (loopRemainingRef.current <= 0) {
        setLooping(false);
        return;
      }
      loopRemainingRef.current -= 1;
      void postChronoOp({ op: "advance", deltaMs: LOOP_STEP_MS }).then((result) => {
        if (!cancelled && result.status) setStatus(result.status);
      });
    }, LOOP_TICK_INTERVAL_MS);

    return () => {
      cancelled = true;
      window.clearInterval(timer);
      const liveGame = getChronoSimulatableGame();
      if (liveGame) resetChronoTimeScale(liveGame);
    };
  }, [looping]);

  if (!enabled) return null;

  const startLoop = () => {
    loopRemainingRef.current = Math.max(1, Math.round(daysToRun));
    setLooping(true);
  };
  const stopLoop = () => setLooping(false);

  return (
    <div
      style={{
        position: "absolute",
        bottom: 12,
        right: 12,
        zIndex: 2147483000,
        fontFamily: "ui-monospace, monospace",
        fontSize: 12,
        color: "#e8e8f0",
        background: "rgba(18, 16, 28, 0.94)",
        border: "1px solid #6b5bd6",
        borderRadius: 10,
        boxShadow: "0 6px 24px rgba(0,0,0,0.45)",
        width: minimized ? 168 : 280,
        overflow: "hidden",
      }}
    >
      <button
        type="button"
        onClick={() => setMinimized((value) => !value)}
        style={{
          width: "100%",
          textAlign: "left",
          padding: "6px 10px",
          background: "#3a2f7a",
          color: "#fff",
          border: "none",
          cursor: "pointer",
          fontWeight: 700,
          letterSpacing: "0.02em",
        }}
      >
        {"⏱"} Chrono-DeLorean {minimized ? "▸" : "▾"}
      </button>

      {!minimized && (
        <div style={{ padding: 10, display: "flex", flexDirection: "column", gap: 8 }}>
          <div style={{ opacity: 0.85 }}>
            {status
              ? `Sim: ${formatOffset(status.offsetMs)}`
              : pollError
                ? pollError
                : "Loading…"}
          </div>
          {status && (
            <div style={{ opacity: 0.6, fontSize: 11 }}>
              {new Date(status.simulatedNowIso).toLocaleString()}
            </div>
          )}

          <form action={formAction} style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
            {Object.keys(ADVANCE_PRESETS).map((op) => (
              <button
                key={op}
                type="submit"
                name="op"
                value={op}
                disabled={isActionPending}
                style={presetButtonStyle}
              >
                {op.replace("advance-", "+").replace("rewind-", "-")}
              </button>
            ))}
            <button type="submit" name="op" value="reset" disabled={isActionPending} style={presetButtonStyle}>
              reset
            </button>
          </form>

          <form action={formAction} style={{ display: "flex", gap: 6, alignItems: "center" }}>
            <input
              type="datetime-local"
              name="datetime"
              style={{ flex: 1, fontSize: 11, background: "#1c1930", color: "#fff", border: "1px solid #4a417a" }}
            />
            <input type="hidden" name="op" value="set-absolute" />
            <button type="submit" disabled={isActionPending} style={presetButtonStyle}>
              jump
            </button>
          </form>

          {actionState.error && <div style={{ color: "#ff8a8a" }}>{actionState.error}</div>}

          <div style={{ borderTop: "1px solid #3a2f7a", paddingTop: 8, display: "flex", gap: 6, alignItems: "center" }}>
            <input
              type="number"
              min={1}
              max={365}
              value={daysToRun}
              onChange={(event) => setDaysToRun(Number(event.target.value) || 1)}
              disabled={looping}
              style={{ width: 48, fontSize: 11, background: "#1c1930", color: "#fff", border: "1px solid #4a417a" }}
            />
            <span style={{ opacity: 0.7 }}>days</span>
            {looping ? (
              <button type="button" onClick={stopLoop} style={presetButtonStyle}>
                stop
              </button>
            ) : (
              <button type="button" onClick={startLoop} style={presetButtonStyle}>
                run loop
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

const presetButtonStyle: CSSProperties = {
  background: "#2c2456",
  color: "#e8e8f0",
  border: "1px solid #4a417a",
  borderRadius: 6,
  padding: "3px 7px",
  cursor: "pointer",
  fontSize: 11,
};
