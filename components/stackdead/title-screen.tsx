"use client";

import Link from "next/link";
import { useState } from "react";
import { StackDeadLogo } from "@/components/brand/stackdead-logo";
import { MEDALS } from "@/lib/stackdead/medals";
import type { Progress } from "@/lib/stackdead/progress";
import { COVER } from "./cover-style";

function howToPlay(touch: boolean): string[] {
  return [
    touch
      ? "Left thumb moves. Touch the middle or right of the screen to shoot there. Hold to keep firing and slide to turn. A touch on a zombie locks on to it. The grenade button under the reload button lobs a frag: it goes off after a moment, so throw and run."
      : "WASD moves, the mouse aims, click fires (hold for automatic guns), R reloads, V knifes, G throws a frag, 1-3 or the wheel swaps guns.",
    `Zombies come into the yard and tear the boards off the windows. Stand at a window and hold ${touch ? "USE" : "E"} to put the boards back: 10 points each.`,
    `Points buy things. Walk up to a gun on the wall and ${touch ? "tap USE" : "press E"} to buy it (or its ammo). The boarded door opens the east room. You carry two guns, or three with the Mule Kick perk.`,
    "Zombies drop power-ups that only sit for a while. Walk over them: Insta-Kill, Double Points, Max Ammo, Carpenter (fixes every window) and Kaboom (kills them all).",
    "Hold out as many rounds as you can. Your health comes back if you stay out of reach.",
  ];
}

const TITLE_CSS = `
@keyframes sd-drift { from { transform: scale(1.03) translate3d(0,0,0); } to { transform: scale(1.1) translate3d(-1.6%, -1%, 0); } }
@keyframes sd-glow { 0%,100% { box-shadow: 0 0 0 0 rgba(125,255,60,0), 0 6px 0 #1b6a12, 0 12px 24px rgba(0,0,0,.55); } 50% { box-shadow: 0 0 28px 4px rgba(125,255,60,.5), 0 6px 0 #1b6a12, 0 12px 24px rgba(0,0,0,.55); } }
@keyframes sd-rise { from { opacity: 0; transform: translate3d(0,14px,0); } to { opacity: 1; transform: none; } }
@keyframes sd-bob { 0%,100% { transform: translate3d(0,0,0); } 50% { transform: translate3d(0,-5px,0); } }
.sd-title-bg { animation: sd-drift 24s ease-in-out infinite alternate; }
.sd-rise { animation: sd-rise .6s ease-out both; }
.sd-logo { animation: sd-bob 5s ease-in-out infinite; }
.sd-play { animation: sd-glow 2.4s ease-in-out infinite; }
.sd-play:active { transform: translate3d(0,4px,0); }
@media (prefers-reduced-motion: reduce) { .sd-title-bg, .sd-rise, .sd-logo, .sd-play { animation: none; } }
`;

export function TitleScreen({ touch, progress, onPlay, onTogether, inviteCode }: { touch: boolean; progress: Progress; onPlay: () => void; onTogether: () => void; inviteCode: string | null }) {
  const [help, setHelp] = useState(false);
  return (
    <div data-testid="stackdead-gate" style={{ ...COVER, justifyContent: "flex-end", gap: 0, padding: 0, overflow: "hidden", background: "#0a0820" }}>
      <style>{TITLE_CSS}</style>
      <div
        className="sd-title-bg"
        aria-hidden
        style={{ position: "absolute", inset: 0, backgroundImage: "url(/stackdead/keyart.webp)", backgroundSize: "cover", backgroundPosition: "50% 60%" }}
      />
      {/* Dark at the top and bottom where the logo and the button sit, clear in the middle where the fight is. */}
      <div
        aria-hidden
        style={{ position: "absolute", inset: 0, background: "linear-gradient(180deg, rgba(6,4,18,.55) 0%, rgba(6,4,18,0) 34%, rgba(6,4,18,0) 58%, rgba(6,4,18,.8) 100%)" }}
      />
      <div
        className="sd-rise"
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
            className="sd-logo"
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
            {howToPlay(touch).map((line) => (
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
            <div data-testid="stackdead-best" style={{ fontSize: 12, fontWeight: 700, letterSpacing: "0.04em", color: "#d6dce6", textShadow: "0 1px 4px rgba(0,0,0,.9)" }}>
              Best: round {progress.bestWave} · {progress.bestScore.toLocaleString("en-US")} pts{progress.escapes > 0 ? ` · got out ${progress.escapes}×` : ""}{progress.medals.length > 0 ? ` · ${progress.medals.length}/${MEDALS.length} medals` : ""}
            </div>
          )}
          <button
            type="button"
            className="sd-play"
            data-testid="stackdead-play"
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
            data-testid="stackdead-together"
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
