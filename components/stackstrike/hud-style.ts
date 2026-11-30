import type Phaser from "phaser";

/**
 * How StackDead's in-game HUD looks: the title screen's slime green on dark
 * plum panels, lettered in Baloo 2 (the same face as the logo). The scene
 * decides what to show and where; this holds the colours, the font and the few
 * shapes that get drawn over and over.
 */

export const SLIME = { light: 0xd7ff5a, mid: 0x7be820, deep: 0x46bb1f, dark: 0x06210f, glow: 0x7dff3a };
export const HOT = { light: 0xff9a8a, mid: 0xff4d4d, deep: 0xc22222 };
export const PLUM = { panel: 0x1b0f31, deep: 0x0a0618 };
export const GOLD = 0xffd98a;

/** The same colours as CSS strings, for text. */
export const INK = {
  slime: "#d7ff5a",
  slimeDark: "#06210f",
  pale: "#e9f3d8",
  muted: "#a99fc4",
  gold: "#ffd98a",
  hot: "#ff7d7d",
  stroke: "#0a0618",
};

export const HUD_FONT = '"StackDead Baloo", ui-rounded, "SF Pro Rounded", "Segoe UI Variable Display", Nunito, system-ui, sans-serif';
/** Baloo 2 is a variable font, so 800 is its heaviest cut and not a synthetic bold. */
export const HUD_WEIGHT = "800";

let loading: Promise<void> | null = null;

/**
 * Loads Baloo 2 into the page so canvas text can use it. Text drawn before a
 * font arrives stays in the fallback until it changes, so the game waits for
 * this. A font that fails to load is not worth stopping for: the stack falls
 * back to the system's rounded face.
 */
export function loadHudFont(): Promise<void> {
  if (loading) return loading;
  loading = (async () => {
    try {
      const face = new FontFace("StackDead Baloo", "url(/stackstrike/baloo2.woff2) format('woff2')", { weight: "400 800", style: "normal" });
      document.fonts.add(await face.load());
    } catch {
      // The fallback stack is fine.
    }
  })();
  return loading;
}

/** What the health bar is made of at a given share of health: green, then red once it is low. */
export function healthTone(ratio: number): { light: number; mid: number; deep: number } {
  return ratio > 0.3 ? SLIME : HOT;
}

type Graphics = Phaser.GameObjects.Graphics;

/** A dark plum card with a thin slime edge: what every block of HUD text sits on. */
export function drawPanel(g: Graphics, x: number, y: number, w: number, h: number, radius: number, u: number, edge: number = SLIME.glow, alpha = 0.82): void {
  g.fillStyle(PLUM.panel, alpha);
  g.fillRoundedRect(x, y, w, h, radius);
  g.lineStyle(1.5 * u, edge, 0.5);
  g.strokeRoundedRect(x, y, w, h, radius);
}

/** A glossy rounded bar: a dark track, then the fill in three tones with a highlight, as on the logo's letters. */
export function drawGlossBar(g: Graphics, x: number, y: number, w: number, h: number, ratio: number, tone: { light: number; mid: number; deep: number }, u: number): void {
  const r = h / 2;
  g.fillStyle(PLUM.deep, 0.85);
  g.fillRoundedRect(x, y, w, h, r);
  const filled = Math.max(0, Math.min(1, ratio));
  if (filled > 0) {
    const fw = Math.max(h, w * filled);
    g.fillStyle(tone.deep, 1);
    g.fillRoundedRect(x, y, fw, h, r);
    g.fillStyle(tone.mid, 1);
    g.fillRoundedRect(x, y, fw, h * 0.66, { tl: r, tr: r, bl: 0, br: 0 });
    g.fillStyle(tone.light, 0.6);
    g.fillRoundedRect(x + h * 0.35, y + h * 0.14, Math.max(0, fw - h * 0.7), h * 0.22, h * 0.11);
  }
  g.lineStyle(1.5 * u, SLIME.dark, 0.95);
  g.strokeRoundedRect(x, y, w, h, r);
}

/** A round slime-green badge, for the round number and the use button. */
export function drawBadge(g: Graphics, cx: number, cy: number, radius: number, u: number, strength = 1): void {
  g.fillStyle(SLIME.dark, 0.95 * strength);
  g.fillCircle(cx, cy, radius + 2 * u);
  g.fillStyle(SLIME.deep, strength);
  g.fillCircle(cx, cy, radius);
  g.fillStyle(SLIME.mid, strength);
  g.fillCircle(cx, cy - radius * 0.1, radius * 0.88);
  g.fillStyle(SLIME.light, 0.55 * strength);
  g.fillEllipse(cx - radius * 0.2, cy - radius * 0.5, radius * 0.9, radius * 0.38);
}
