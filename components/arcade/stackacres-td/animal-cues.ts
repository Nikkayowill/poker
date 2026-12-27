/**
 * The bubbles over the farm's animals: the emote bubble's own shape (the common
 * atlas's `emote_*` frames) with what the animal wants or has inside it. Small
 * pixel grids drawn to a canvas texture once and reused, the way
 * quarry-sprites.ts draws the woods' animals.
 */

import type * as Phaser from "phaser";
import type { StackAcresLivestock } from "@/lib/stackacres/catalogue";
import type { HerdCue } from "@/lib/stackacres/herd-mind";

export type AnimalBubble = "feed" | "egg" | "fleece" | "milk" | "sale" | "heart" | "sleep" | "exclaim";

/** `.` clear, `K` the rim, `W` paper, `S` its shaded side. Same 11 by 12 cell as the emotes. */
const BUBBLE = [
  "KWWWWWSSSSK",
  "WWWWWWSSSSS",
  "WWWWWWSSSSS",
  "WWWWWSSSSSS",
  "WWWWSSSSSSS",
  "WSSSSSSSSSS",
  "SSSSSSSSSSS",
  "SSSSSSSSSSS",
  "KSSSSSSSSSK",
  ".KKKKSKKKK.",
  ".....KSK...",
  "......K....",
] as const;

const PAPER: Readonly<Record<string, string>> = { K: "#131118", W: "#f8f8f7", S: "#e6e5e0" };

/** Drawn from two in and one down inside the bubble. */
const MARKS: Readonly<Partial<Record<AnimalBubble, { colours: Readonly<Record<string, string>>; rows: readonly string[] }>>> = {
  // An ear of wheat: feed.
  feed: {
    colours: { a: "#e2a93b", b: "#b87a24", c: "#5f8a3a" },
    rows: ["...a...", ".a.b.a.", "..aba..", ".a.b.a.", "..aba..", "...c...", "...c..."],
  },
  egg: {
    colours: { a: "#fffaf0", b: "#e4c9a0", k: "#6b4a30" },
    rows: ["..kkk..", ".kaaak.", "kaaaabk", "kaaaabk", "kaaabbk", ".kbbbk.", "..kkk.."],
  },
  fleece: {
    colours: { a: "#ffffff", b: "#c9cede", k: "#54587a" },
    rows: [".kk.kk.", "kaakaak", "kaaaaak", ".kaaabk", "kaaaabk", "kbabbbk", ".kk.kk."],
  },
  milk: {
    colours: { a: "#ffffff", b: "#9fb4d6", k: "#3a4a6b" },
    rows: ["..kkk..", "..kbk..", ".kaaak.", ".kaabk.", ".kaabk.", ".kaabk.", ".kkkkk."],
  },
  sale: {
    colours: { a: "#ffd75e", b: "#c98a1e", k: "#6b4410" },
    rows: ["..kkk..", ".kaaak.", "kaabaak", "kaabaak", "kaabaak", ".kaaak.", "..kkk.."],
  },
};

export function cueTextureKey(bubble: AnimalBubble): string {
  return `stackacres-cue-${bubble}`;
}

/** The bubble an animal's cue shows, by what it is and what it makes. */
export function bubbleFor(cue: HerdCue, kind: StackAcresLivestock): AnimalBubble {
  switch (cue) {
    case "hungry":
      return "feed";
    case "ready":
      return kind === "hen" ? "egg" : kind === "pig" ? "fleece" : kind === "cattle" ? "milk" : "sale";
    case "love":
    case "settled":
      return "heart";
    case "asleep":
      return "sleep";
    case "startled":
      return "exclaim";
  }
}

/** The texture and frame a bubble is drawn from: the emotes the game already has, or one of the marks here. */
export function bubbleArt(scene: Phaser.Scene, bubble: AnimalBubble): { key: string; frame?: string } {
  const mark = MARKS[bubble];
  if (!mark) return { key: "common", frame: `emote_${bubble}` };
  const key = cueTextureKey(bubble);
  if (scene.textures.exists(key)) return { key };
  const texture = scene.textures.createCanvas(key, BUBBLE[0].length, BUBBLE.length);
  if (!texture) return { key: "common", frame: "emote_exclaim" };
  const ctx = texture.getContext();
  const paint = (rows: readonly string[], colours: Readonly<Record<string, string>>, ox: number, oy: number) => {
    rows.forEach((row, y) => {
      [...row].forEach((cell, x) => {
        const colour = colours[cell];
        if (!colour) return;
        ctx.fillStyle = colour;
        ctx.fillRect(x + ox, y + oy, 1, 1);
      });
    });
  };
  paint(BUBBLE, PAPER, 0, 0);
  paint(mark.rows, mark.colours, 2, 1);
  texture.refresh();
  scene.textures.get(key).setFilter(0);
  return { key };
}
