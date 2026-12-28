"use client";

import Link from "next/link";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { COVER } from "./cover-style";
import { HUD_FONT } from "./hud-style";
import { LoadingScreen } from "./loading-screen";
import { loadProgress, NEW_PROGRESS, type Progress } from "@/lib/stackdead/progress";
import { moveOldSaves, MUTE_KEY } from "@/lib/stackdead/old-name";
import { closeMessage, PartyScreen } from "./party-screen";
import { roomCodeFromSearch } from "@/lib/stackdead/net/room";
import { TitleScreen } from "./title-screen";
import { useStackDeadPhaser } from "./use-stackdead-phaser";
import type { NetPlay, StackDeadScene } from "./stackdead-scene";

/**
 * Mounts StackDead full screen. The title screen's Play tap is the user gesture browsers require before
 * fullscreen and a landscape lock. iPhone Safari allows neither, so an upright phone pauses behind a rotate screen.
 */

function rememberedMuted(): boolean {
  try {
    moveOldSaves(window.localStorage);
    return window.localStorage.getItem(MUTE_KEY) === "1";
  } catch {
    return false;
  }
}

function useMedia(query: string): boolean | null {
  return useSyncExternalStore<boolean | null>(
    (notify) => {
      const list = window.matchMedia(query);
      list.addEventListener("change", notify);
      return () => list.removeEventListener("change", notify);
    },
    () => window.matchMedia(query).matches,
    () => null,
  );
}

/** Not every browser's TypeScript lib knows `lock`, and many browsers refuse it; both are fine. */
function lockLandscape(): void {
  const orientation = screen.orientation as ScreenOrientation & { lock?: (mode: string) => Promise<void> };
  try {
    void orientation.lock?.("landscape").catch(() => {});
  } catch {
    // Unsupported (iPhone Safari): the rotate screen covers it instead.
  }
}

const PAGE: React.CSSProperties = {
  position: "fixed",
  inset: 0,
  zIndex: 1000,
  background: "#000",
  touchAction: "none",
  userSelect: "none",
  WebkitUserSelect: "none",
  WebkitTouchCallout: "none",
  overscrollBehavior: "none",
  fontFamily: "system-ui, sans-serif",
};

const PILL: React.CSSProperties = {
  background: "rgba(10,6,24,.45)",
  border: 0,
  borderRadius: 999,
  color: "#e9f3d8",
  font: `800 11px ${HUD_FONT}`,
  padding: "2px 10px",
};

function leaveRoom(play: NetPlay | null): void {
  if (play?.role.kind === "host") play.role.host.close();
  else play?.role.guest.leave();
}

export function StackDeadGame() {
  const pageRef = useRef<HTMLDivElement>(null);
  const hostRef = useRef<HTMLDivElement>(null);
  const probeRef = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<StackDeadScene | null>(null);
  const heldUpright = useRef(false);

  // null until we are on the client and can ask the screen.
  const touch = useMedia("(pointer: coarse)");
  const portrait = useMedia("(orientation: portrait)") === true;
  const [begun, setBegun] = useState(false);
  const [lobby, setLobby] = useState(false);
  const [net, setNet] = useState<NetPlay | null>(null);
  const netRef = useRef<NetPlay | null>(null);
  const [lost, setLost] = useState("");
  const [ended, setEnded] = useState(false);
  const [inviteCode] = useState<string | null>(() => (typeof window === "undefined" ? null : roomCodeFromSearch(window.location.search)));
  const [sceneReady, setSceneReady] = useState(false);
  const [minShown, setMinShown] = useState(false);
  useEffect(() => {
    if (!begun) return;
    const timer = window.setTimeout(() => setMinShown(true), 1800);
    return () => window.clearTimeout(timer);
  }, [begun]);
  const [muted, setMuted] = useState<boolean>(() => (typeof window === "undefined" ? false : rememberedMuted()));
  const mutedRef = useRef(muted);
  const [progress] = useState<Progress>(() => (typeof window === "undefined" ? NEW_PROGRESS : loadProgress()));

  useEffect(() => {
    const root = document.documentElement;
    const previous = root.style.overscrollBehavior;
    root.style.overscrollBehavior = "none";
    return () => {
      root.style.overscrollBehavior = previous;
      try {
        screen.orientation?.unlock?.();
        if (document.fullscreenElement) void document.exitFullscreen();
      } catch {
        // Not all browsers allow it; nothing to undo then.
      }
    };
  }, []);

  useEffect(() => {
    mutedRef.current = muted;
    sceneRef.current?.setMuted(muted);
    try {
      window.localStorage.setItem(MUTE_KEY, muted ? "1" : "0");
    } catch {
      // Not remembered; nothing is lost.
    }
  }, [muted]);

  const uprightPhone = touch === true && portrait;

  useEffect(() => () => leaveRoom(netRef.current), []);

  const stopRun = (toLobby: boolean) => {
    setEnded(false);
    setBegun(false);
    setSceneReady(false);
    setMinShown(false);
    setLobby(toLobby);
  };

  useEffect(() => {
    if (!net || net.role.kind !== "guest") return;
    const guest = net.role.guest;
    const offClose = guest.onClose((reason) => {
      const message = closeMessage(reason);
      if (message) setLost(message);
    });
    const offRoster = guest.onRoster((_roster, phase) => {
      if (phase === "lobby") stopRun(true);
    });
    return () => {
      offClose();
      offRoster();
    };
  }, [net]);

  useEffect(() => {
    heldUpright.current = uprightPhone;
    sceneRef.current?.setPaused(uprightPhone);
  }, [uprightPhone]);

  useStackDeadPhaser({
    touch,
    begun,
    hostRef,
    probeRef,
    sceneRef,
    heldUpright,
    mutedRef,
    netRef,
    onReady: () => setSceneReady(true),
    onRunEnd: () => setEnded(true),
    onFail: () => setLost("StackDead could not load. Check your connection and try again."),
  });

  const goFullscreen = () => {
    if (touch) {
      const page = pageRef.current;
      try {
        if (page?.requestFullscreen) void page.requestFullscreen({ navigationUI: "hide" }).then(lockLandscape, lockLandscape);
        else lockLandscape();
      } catch {
        lockLandscape();
      }
    }
  };

  const begin = () => {
    goFullscreen();
    setBegun(true);
  };

  const startTogether = (play: NetPlay) => {
    netRef.current = play;
    setNet(play);
    setLobby(false);
    setEnded(false);
    setBegun(true);
  };

  const playAgain = () => {
    if (net?.role.kind !== "host") return;
    net.role.host.rematch();
    stopRun(true);
  };

  const forgetParty = () => {
    netRef.current = null;
    setNet(null);
  };

  const backToMenu = () => {
    leaveRoom(netRef.current);
    forgetParty();
    setLost("");
    stopRun(false);
  };

  return (
    <div ref={pageRef} style={PAGE}>
      <div ref={hostRef} data-testid="stackdead-host" style={{ position: "absolute", inset: 0 }} />

      {/* Zero-size probe: its padding is the device's safe-area insets, which the scene reads. */}
      <div
        ref={probeRef}
        aria-hidden
        style={{
          position: "absolute",
          visibility: "hidden",
          pointerEvents: "none",
          paddingTop: "env(safe-area-inset-top)",
          paddingRight: "env(safe-area-inset-right)",
          paddingBottom: "env(safe-area-inset-bottom)",
          paddingLeft: "env(safe-area-inset-left)",
        }}
      />

      {begun && (
        <Link
          href="/"
          style={{
            position: "absolute",
            left: "50%",
            top: "calc(8px + env(safe-area-inset-top))",
            transform: "translateX(-50%)",
            zIndex: 2,
            ...PILL,
            textDecoration: "none",
          }}
        >
          ← Exit
        </Link>
      )}

      {begun && (
        <button
          type="button"
          data-testid="stackdead-sound"
          aria-pressed={!muted}
          onClick={() => setMuted((value) => !value)}
          style={{
            position: "absolute",
            left: "calc(50% + 46px)",
            top: "calc(8px + env(safe-area-inset-top))",
            zIndex: 2,
            ...PILL,
            color: muted ? "#8b82a8" : PILL.color,
            cursor: "pointer",
          }}
        >
          {muted ? "Sound off" : "Sound on"}
        </button>
      )}

      {begun && !(sceneReady && minShown) && <LoadingScreen />}

      {touch !== null && !begun && !lobby && (
        <TitleScreen
          touch={touch}
          progress={progress}
          onPlay={begin}
          onTogether={() => setLobby(true)}
          inviteCode={inviteCode}
        />
      )}

      {touch !== null && !begun && lobby && (
        <PartyScreen initialCode={inviteCode} onGesture={goFullscreen} onBack={() => setLobby(false)} onStart={startTogether} onLeft={forgetParty} resume={net} />
      )}

      {begun && ended && net && !lost && (
        <div data-testid="stackdead-rematch" style={{ position: "absolute", left: 0, right: 0, bottom: "calc(14px + env(safe-area-inset-bottom))", zIndex: 4, display: "flex", justifyContent: "center", pointerEvents: "none" }}>
          {net.role.kind === "host" ? (
            <button type="button" data-testid="stackdead-again" onClick={playAgain} style={{ ...PILL, pointerEvents: "auto", fontSize: 15, padding: "8px 28px", cursor: "pointer", background: "#7be820", color: "#06210f" }}>
              PLAY AGAIN
            </button>
          ) : (
            <div style={{ ...PILL, fontSize: 13, padding: "6px 16px" }}>Waiting for the host to start another run…</div>
          )}
        </div>
      )}

      {lost && (
        <div data-testid="stackdead-lost" style={{ ...COVER, zIndex: 12, background: "rgba(5,5,6,.92)" }}>
          <div style={{ fontSize: 20, fontWeight: 800 }}>{lost}</div>
          <button type="button" onClick={backToMenu} style={{ ...PILL, fontSize: 15, padding: "8px 24px", cursor: "pointer" }}>
            Back to the menu
          </button>
        </div>
      )}

      {uprightPhone && (
        <div data-testid="stackdead-rotate" style={{ ...COVER, zIndex: 10 }}>
          <div style={{ fontSize: 46, transform: "rotate(90deg)" }}>📱</div>
          <div style={{ fontSize: 20, fontWeight: 800 }}>Turn your phone sideways</div>
          <div style={{ fontSize: 13, color: "#9aa3af" }}>StackDead plays in landscape.</div>
        </div>
      )}
    </div>
  );
}
