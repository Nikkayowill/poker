"use client";

import Link from "next/link";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { StackDeadLogo } from "@/components/brand/stackdead-logo";
import { HUD_FONT, loadHudFont } from "./hud-style";
import { LoadingScreen } from "./loading-screen";
import { frameLimitFor, measureRefreshInterval } from "@/lib/stackstrike/frame-cap";
import { MEDALS } from "@/lib/stackstrike/medals";
import { loadProgress, NEW_PROGRESS, type Progress } from "@/lib/stackstrike/progress";
import { closeMessage, PartyScreen } from "./party-screen";
import { roomCodeFromSearch } from "@/lib/stackstrike/net/room";
import type { Insets, NetPlay, StackStrikeScene } from "./stackstrike-scene";

/**
 * Mounts StackStrike full screen. It is a phone game played sideways, so:
 *
 * - A title screen comes first. On a touch device its Play button is the
 *   user gesture browsers require before they
 *   will go fullscreen and lock the screen to landscape. Where locking is not
 *   possible (iPhone Safari), the game pauses behind a "rotate your phone"
 *   screen while held upright.
 * - The canvas is drawn at the device's pixel ratio (capped) so shapes are
 *   sharp on a phone, and the scene is told the safe-area insets so the HUD
 *   keeps clear of a notch.
 *
 * Phaser and the scene are imported at runtime so none of it lands in any
 * other page's bundle.
 */

/** A phone draws at 1.5x: about 40% fewer pixels than 2x, which is most of the battery a frame costs. A desktop keeps 2x. */
const MAX_PIXEL_RATIO = 2;
const PHONE_PIXEL_RATIO = 1.5;

const MUTE_KEY = "stackstrike:muted";

/** Whether sound was turned off last time, if the browser lets us remember. */
function rememberedMuted(): boolean {
  try {
    return window.localStorage.getItem(MUTE_KEY) === "1";
  } catch {
    return false;
  }
}

function pixelRatio(): number {
  const phone = window.matchMedia?.("(pointer: coarse)").matches ?? false;
  return Math.min(phone ? PHONE_PIXEL_RATIO : MAX_PIXEL_RATIO, window.devicePixelRatio || 1);
}

/** A media query as live state. null on the server, where there is no screen to ask. */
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

/** The small Exit and Sound buttons over the game: a plum pill with a slime edge, like the HUD cards. */
const PILL: React.CSSProperties = {
  background: "rgba(10,6,24,.45)",
  border: 0,
  borderRadius: 999,
  color: "#e9f3d8",
  font: `800 11px ${HUD_FONT}`,
  padding: "2px 10px",
};

const COVER: React.CSSProperties = {
  position: "absolute",
  inset: 0,
  zIndex: 5,
  display: "flex",
  flexDirection: "column",
  alignItems: "center",
  justifyContent: "center",
  gap: 14,
  padding: "16px 24px",
  textAlign: "center",
  color: "#e6edf3",
  background: "#050506",
};

export function StackStrikeGame() {
  const pageRef = useRef<HTMLDivElement>(null);
  const hostRef = useRef<HTMLDivElement>(null);
  const probeRef = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<StackStrikeScene | null>(null);
  const heldUpright = useRef(false);

  // null until we are on the client and can ask the screen.
  const touch = useMedia("(pointer: coarse)");
  const portrait = useMedia("(orientation: portrait)") === true;
  const [begun, setBegun] = useState(false);
  const started = begun;
  // Playing together: the lobby, the run's session once it has started, and why it ended early if it did.
  const [lobby, setLobby] = useState(false);
  const [net, setNet] = useState<NetPlay | null>(null);
  const netRef = useRef<NetPlay | null>(null);
  const [lost, setLost] = useState("");
  // The shared run is over and the host can start another.
  const [ended, setEnded] = useState(false);
  // A link to a friend's room carries its code.
  const [inviteCode] = useState<string | null>(() => (typeof window === "undefined" ? null : roomCodeFromSearch(window.location.search)));
  // The loading screen stays until the scene says it is ready and the tip has had a moment to be read.
  const [sceneReady, setSceneReady] = useState(false);
  const [minShown, setMinShown] = useState(false);
  useEffect(() => {
    if (!begun) return;
    const timer = window.setTimeout(() => setMinShown(true), 1800);
    return () => window.clearTimeout(timer);
  }, [begun]);
  // Only shown once play has started, which is on the client, so reading storage here is safe.
  const [muted, setMuted] = useState<boolean>(() => (typeof window === "undefined" ? false : rememberedMuted()));
  const mutedRef = useRef(muted);
  // Read on the client only; the title screen does not render until the screen has been asked.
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

  // Leaving the page ends the host's run and tells the host a guest went.
  useEffect(
    () => () => {
      const play = netRef.current;
      if (!play) return;
      if (play.role.kind === "host") play.role.host.close();
      else play.role.guest.leave();
    },
    [],
  );

  // Back from the run to the lobby, keeping the room and the people.
  const toLobby = () => {
    setEnded(false);
    setBegun(false);
    setSceneReady(false);
    setMinShown(false);
    setLobby(true);
  };

  // A guest whose host is gone has nothing left to play, and one whose host starts over goes back to the lobby.
  useEffect(() => {
    if (!net || net.role.kind !== "guest") return;
    const guest = net.role.guest;
    const offClose = guest.onClose((reason) => {
      const message = closeMessage(reason);
      if (message) setLost(message);
    });
    const offRoster = guest.onRoster((_roster, phase) => {
      if (phase === "lobby") toLobby();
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

  useEffect(() => {
    const host = hostRef.current;
    if (touch === null || !started || !host) return;
    let cancelled = false;
    let observer: ResizeObserver | null = null;
    let game: { destroy: (removeCanvas: boolean) => void } | null = null;

    const readInsets = (): Insets => {
      const probe = probeRef.current;
      if (!probe) return { top: 0, right: 0, bottom: 0, left: 0 };
      const style = getComputedStyle(probe);
      return {
        top: parseFloat(style.paddingTop) || 0,
        right: parseFloat(style.paddingRight) || 0,
        bottom: parseFloat(style.paddingBottom) || 0,
        left: parseFloat(style.paddingLeft) || 0,
      };
    };

    void (async () => {
      const [Phaser, { StackStrikeScene: SceneClass }, refresh] = await Promise.all([
        import("phaser"),
        import("./stackstrike-scene"),
        measureRefreshInterval(),
        loadHudFont(),
      ] as const);
      if (cancelled) return;

      const scene = new SceneClass({ touch, pixelRatio, insets: readInsets, onReady: () => setSceneReady(true), net: netRef.current ?? undefined, onRunEnd: () => setEnded(true) });
      sceneRef.current = scene;
      scene.setPaused(heldUpright.current);
      scene.setMuted(mutedRef.current);

      const size = () => {
        const ratio = pixelRatio();
        return {
          width: Math.max(16, Math.floor(host.clientWidth * ratio)),
          height: Math.max(16, Math.floor(host.clientHeight * ratio)),
        };
      };
      const first = size();
      const instance = new Phaser.Game({
        type: Phaser.AUTO,
        parent: host,
        backgroundColor: "#000000",
        // Drawn at device resolution; the canvas is then stretched back to the host in CSS.
        scale: { mode: Phaser.Scale.NONE, width: first.width, height: first.height },
        // A 144 Hz screen would draw the scene more than twice as often as a phone does, so draw about 60 to 72 a second.
        fps: { limit: refresh === null ? 0 : frameLimitFor(refresh) },
        scene,
      });
      game = instance;

      const fit = () => {
        const canvas = instance.canvas;
        canvas.style.width = "100%";
        canvas.style.height = "100%";
        canvas.style.display = "block";
        instance.scale.updateBounds();
      };
      fit();
      instance.scale.on("resize", fit);

      observer = new ResizeObserver(() => {
        const next = size();
        instance.scale.resize(next.width, next.height);
        fit();
      });
      observer.observe(host);
    })();

    return () => {
      cancelled = true;
      observer?.disconnect();
      game?.destroy(true);
      game = null;
      sceneRef.current = null;
    };
  }, [touch, started]);

  const goFullscreen = () => {
    // A desktop has nothing to unlock. A phone goes fullscreen and locks to landscape.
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
    toLobby();
  };

  const backToMenu = () => {
    const play = netRef.current;
    netRef.current = null;
    if (play?.role.kind === "host") play.role.host.close();
    else play?.role.guest.leave();
    setNet(null);
    setLost("");
    setEnded(false);
    setLobby(false);
    setBegun(false);
    setSceneReady(false);
    setMinShown(false);
  };

  return (
    <div ref={pageRef} style={PAGE}>
      <div ref={hostRef} data-testid="stackstrike-host" style={{ position: "absolute", inset: 0 }} />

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

      {started && (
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

      {started && (
        <button
          type="button"
          data-testid="stackstrike-sound"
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

      {started && !(sceneReady && minShown) && <LoadingScreen />}

      {touch !== null && !started && !lobby && (
        <TitleScreen
          touch={touch}
          progress={progress}
          onPlay={begin}
          onTogether={() => setLobby(true)}
          inviteCode={inviteCode}
        />
      )}

      {touch !== null && !started && lobby && (
        <PartyScreen key={net?.room ?? "new"} initialCode={inviteCode} onGesture={goFullscreen} onBack={() => setLobby(false)} onStart={startTogether} resume={net} />
      )}

      {started && ended && net && !lost && (
        <div data-testid="stackstrike-rematch" style={{ position: "absolute", left: 0, right: 0, bottom: "calc(14px + env(safe-area-inset-bottom))", zIndex: 4, display: "flex", justifyContent: "center", pointerEvents: "none" }}>
          {net.role.kind === "host" ? (
            <button type="button" data-testid="stackstrike-again" onClick={playAgain} style={{ ...PILL, pointerEvents: "auto", fontSize: 15, padding: "8px 28px", cursor: "pointer", background: "#7be820", color: "#06210f" }}>
              PLAY AGAIN
            </button>
          ) : (
            <div style={{ ...PILL, fontSize: 13, padding: "6px 16px" }}>Waiting for the host to start another run…</div>
          )}
        </div>
      )}

      {lost && (
        <div data-testid="stackstrike-lost" style={{ ...COVER, zIndex: 12, background: "rgba(5,5,6,.92)" }}>
          <div style={{ fontSize: 20, fontWeight: 800 }}>{lost}</div>
          <button type="button" onClick={backToMenu} style={{ ...PILL, fontSize: 15, padding: "8px 24px", cursor: "pointer" }}>
            Back to the menu
          </button>
        </div>
      )}

      {uprightPhone && (
        <div data-testid="stackstrike-rotate" style={{ ...COVER, zIndex: 10 }}>
          <div style={{ fontSize: 46, transform: "rotate(90deg)" }}>📱</div>
          <div style={{ fontSize: 20, fontWeight: 800 }}>Turn your phone sideways</div>
          <div style={{ fontSize: 13, color: "#9aa3af" }}>StackDead plays in landscape.</div>
        </div>
      )}
    </div>
  );
}

const HOW_TO_TOUCH = [
  "Left thumb moves. Touch the middle or right of the screen to shoot there. Hold to keep firing and slide to turn. A touch on a zombie locks on to it. The grenade button under the reload button lobs a frag: it goes off after a moment, so throw and run.",
  "Zombies come into the yard and tear the boards off the windows. Stand at a window and hold USE to put the boards back: 10 points each.",
  "Points buy things. Walk up to a gun on the wall and tap USE to buy it (or its ammo). The boarded door opens the east room. You carry two guns.",
  "Zombies drop power-ups that only sit for a while. Walk over them: Insta-Kill, Double Points, Max Ammo, Carpenter (fixes every window) and Kaboom (kills them all).",
  "Hold out as many rounds as you can. Your health comes back if you stay out of reach.",
];
const HOW_TO_DESKTOP = [
  "WASD moves, the mouse aims, click fires (hold for automatic guns), R reloads, V knifes, G throws a frag, 1-2 or the wheel swaps guns.",
  "Zombies come into the yard and tear the boards off the windows. Stand at a window and hold E to put the boards back: 10 points each.",
  "Points buy things. Walk up to a gun on the wall and press E to buy it (or its ammo). The boarded door opens the east room. You carry two guns.",
  "Zombies drop power-ups that only sit for a while. Walk over them: Insta-Kill, Double Points, Max Ammo, Carpenter (fixes every window) and Kaboom (kills them all).",
  "Hold out as many rounds as you can. Your health comes back if you stay out of reach.",
];

const TITLE_CSS = `
@keyframes ss-drift { from { transform: scale(1.03) translate3d(0,0,0); } to { transform: scale(1.1) translate3d(-1.6%, -1%, 0); } }
@keyframes ss-glow { 0%,100% { box-shadow: 0 0 0 0 rgba(125,255,60,0), 0 6px 0 #1b6a12, 0 12px 24px rgba(0,0,0,.55); } 50% { box-shadow: 0 0 28px 4px rgba(125,255,60,.5), 0 6px 0 #1b6a12, 0 12px 24px rgba(0,0,0,.55); } }
@keyframes ss-rise { from { opacity: 0; transform: translate3d(0,14px,0); } to { opacity: 1; transform: none; } }
@keyframes ss-bob { 0%,100% { transform: translate3d(0,0,0); } 50% { transform: translate3d(0,-5px,0); } }
.ss-title-bg { animation: ss-drift 24s ease-in-out infinite alternate; }
.ss-rise { animation: ss-rise .6s ease-out both; }
.ss-logo { animation: ss-bob 5s ease-in-out infinite; }
.ss-play { animation: ss-glow 2.4s ease-in-out infinite; }
.ss-play:active { transform: translate3d(0,4px,0); }
@media (prefers-reduced-motion: reduce) { .ss-title-bg, .ss-rise, .ss-logo, .ss-play { animation: none; } }
`;

function TitleScreen({ touch, progress, onPlay, onTogether, inviteCode }: { touch: boolean; progress: Progress; onPlay: () => void; onTogether: () => void; inviteCode: string | null }) {
  const [help, setHelp] = useState(false);
  const lines = touch ? HOW_TO_TOUCH : HOW_TO_DESKTOP;
  return (
    <div data-testid="stackstrike-gate" style={{ ...COVER, justifyContent: "flex-end", gap: 0, padding: 0, overflow: "hidden", background: "#0a0820" }}>
      <style>{TITLE_CSS}</style>
      <div
        className="ss-title-bg"
        aria-hidden
        style={{ position: "absolute", inset: 0, backgroundImage: "url(/stackstrike/keyart.webp)", backgroundSize: "cover", backgroundPosition: "50% 60%" }}
      />
      {/* Dark at the top and bottom where the logo and the button sit, clear in the middle where the fight is. */}
      <div
        aria-hidden
        style={{ position: "absolute", inset: 0, background: "linear-gradient(180deg, rgba(6,4,18,.55) 0%, rgba(6,4,18,0) 34%, rgba(6,4,18,0) 58%, rgba(6,4,18,.8) 100%)" }}
      />
      <div
        className="ss-rise"
        style={{
          position: "relative",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "space-between",
          width: "100%",
          height: "100%",
          boxSizing: "border-box",
          padding: "max(10px, env(safe-area-inset-top)) max(16px, env(safe-area-inset-right)) max(12px, env(safe-area-inset-bottom)) max(16px, env(safe-area-inset-left))",
        }}
      >
        <div>
          <Link href="/" style={{ position: "absolute", top: "max(12px, env(safe-area-inset-top))", left: "max(16px, env(safe-area-inset-left))", zIndex: 2, color: "#fff", fontSize: 13, fontWeight: 800, textDecoration: "none", padding: "8px 12px", borderRadius: 999, background: "rgba(8,6,20,.72)", border: "1px solid rgba(255,255,255,.28)" }}>
            ← StackChips home
          </Link>
          <StackDeadLogo
            variant="title"
            className="ss-logo"
            style={{ width: "min(480px, 60vw, 100vh)", height: "auto", filter: "drop-shadow(0 6px 14px rgba(0,0,0,.6))" }}
          />
        </div>

        {help ? (
          <ul
            style={{
              margin: 0,
              padding: "12px 16px 12px 30px",
              width: "min(560px, 90vw)",
              boxSizing: "border-box",
              fontSize: 12,
              lineHeight: 1.45,
              textAlign: "left",
              color: "#e3e8ef",
              background: "rgba(8,6,20,.88)",
              border: "1px solid rgba(255,255,255,.14)",
              borderRadius: 12,
              maxHeight: "50vh",
              overflowY: "auto",
            }}
          >
            {lines.map((line) => (
              <li key={line} style={{ marginBottom: 4 }}>
                {line}
              </li>
            ))}
          </ul>
        ) : (
          <div />
        )}

        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: "clamp(4px, 1.4vh, 10px)" }}>
          {progress.runs > 0 && (
            <div data-testid="stackstrike-best" style={{ fontSize: 12, fontWeight: 700, letterSpacing: "0.04em", color: "#d6dce6", textShadow: "0 1px 4px rgba(0,0,0,.9)" }}>
              Best: round {progress.bestWave} · {progress.bestScore.toLocaleString("en-US")} pts{progress.escapes > 0 ? ` · got out ${progress.escapes}×` : ""}{progress.medals.length > 0 ? ` · ${progress.medals.length}/${MEDALS.length} medals` : ""}
            </div>
          )}
          <button
            type="button"
            className="ss-play"
            data-testid="stackstrike-play"
            onClick={onPlay}
            style={{
              padding: "clamp(8px, 2.2vh, 14px) 64px",
              fontSize: "clamp(18px, 4.6vh, 24px)",
              fontWeight: 900,
              letterSpacing: "0.1em",
              color: "#06210f",
              background: "linear-gradient(#d7ff5a, #7be820 55%, #46bb1f)",
              border: "3px solid #06210f",
              borderRadius: 999,
            }}
          >
            PLAY
          </button>
          <button
            type="button"
            data-testid="stackstrike-together"
            onClick={onTogether}
            style={{ background: "rgba(10,6,24,.55)", border: "2px solid #7be820", borderRadius: 999, color: "#e9f3d8", fontSize: 14, fontWeight: 800, padding: "6px 22px", letterSpacing: "0.04em" }}
          >
            {inviteCode ? `JOIN ROOM ${inviteCode}` : "PLAY TOGETHER · 2-4 PLAYERS"}
          </button>
          <button
            type="button"
            aria-expanded={help}
            onClick={() => setHelp((open) => !open)}
            style={{ background: "transparent", border: 0, color: "#e3e8ef", fontSize: 13, fontWeight: 700, padding: "4px 8px", textDecoration: "underline", textUnderlineOffset: 4, textShadow: "0 1px 4px rgba(0,0,0,.9)" }}
          >
            {help ? "Hide" : "How to play"}
          </button>
          {touch && !help && <div style={{ fontSize: 11, color: "#aab2bf", textShadow: "0 1px 4px rgba(0,0,0,.9)" }}>Plays in landscape.</div>}
        </div>
      </div>
    </div>
  );
}
