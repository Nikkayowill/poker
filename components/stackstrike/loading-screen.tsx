"use client";

import { useState } from "react";

const TIPS = [
  "Keep moving. A crowd that has to chase you spreads out, and a spread-out crowd is easy to shoot.",
  "Hold USE at a broken window to put the boards back. It pays 10 points a board and keeps them out.",
  "Aim for the middle of a zombie. Shots that land dead centre, or at point-blank, hurt more.",
  "A power-up only sits for a short while. Grab it before it blinks out.",
  "Your health comes back if you stay out of reach for a few seconds. Run first, shoot later.",
  "The knife is free and never runs dry. Use it when a gun is empty and one zombie is close.",
  "Two guns is the limit. Pick the ones you can afford to feed.",
  "The upgraded guns, the Chop Shop ones, hit much harder and hold more. Save for it.",
  "Gates cost a lot but open new rooms, and new rooms have new guns and perks.",
];

const LORE = [
  "Calloway Biotech gave the co-op a free feed additive. Nobody asked what was in it.",
  "Dr. Marsh hid the fuses so that nobody could start the generator alone.",
  "The county shut the grid down at midnight and told everyone left in the valley not to wait.",
  "Something the farmers called the Foreman never left the yard.",
];

/** Picked once per mount, so a tip does not change while it is being read. */
function pick<T>(items: readonly T[]): T {
  return items[Math.floor(Math.random() * items.length)];
}

/** Shown between tapping Play and the first frame, while the game's art and sound load. */
export function LoadingScreen() {
  const [tip] = useState(() => pick(TIPS));
  const [lore] = useState(() => pick(LORE));
  return (
    <div
      data-testid="stackstrike-loading"
      role="status"
      aria-live="polite"
      style={{
        position: "absolute",
        inset: 0,
        zIndex: 5,
        background: "#07080c",
        color: "#e8ebf0",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        gap: 18,
        padding: "calc(16px + env(safe-area-inset-top)) 28px calc(16px + env(safe-area-inset-bottom))",
        textAlign: "center",
        font: "500 15px/1.45 system-ui, sans-serif",
      }}
    >
      <style>{`@keyframes ss-load { from { transform: translateX(-100%); } to { transform: translateX(260%); } } @media (prefers-reduced-motion: reduce) { .ss-load-bar { animation: none !important; } }`}</style>
      <div style={{ font: "800 13px system-ui, sans-serif", letterSpacing: 4, color: "#7dff3c" }}>LOADING</div>
      <div style={{ width: 180, height: 4, background: "#1b2029", borderRadius: 2, overflow: "hidden" }}>
        <div className="ss-load-bar" style={{ width: "40%", height: "100%", background: "#7dff3c", animation: "ss-load 1.1s ease-in-out infinite" }} />
      </div>
      <div style={{ maxWidth: 520 }}>
        <div style={{ font: "700 11px system-ui, sans-serif", letterSpacing: 2, color: "#d9a441", marginBottom: 4 }}>TIP</div>
        {tip}
      </div>
      <div style={{ maxWidth: 520, color: "#9aa3af", fontStyle: "italic" }}>{lore}</div>
      <div style={{ maxWidth: 520, fontSize: 11, color: "#6b7380" }}>
        Character and farm art from the Liberated Pixel Cup (LPC) community and StackAcres. Full credits are on the credits page.
      </div>
    </div>
  );
}
