/**
 * The wooden signposts, as pixel grids. A post, and on it one or more plank boards that point left or right
 * and carry a name in a small block font. Drawn at the density the props sheet uses (twice the map's pixels,
 * shown at half size), so the lettering stays crisp next to the trees and buildings.
 *
 * No Phaser in here, so it can be checked and printed without a browser.
 */

export interface SignBoard {
  text: string;
  /** Which way the plank's point faces. */
  points: "left" | "right";
}

export interface SignPixels {
  width: number;
  height: number;
  /** Where the post meets the ground, in grid pixels. */
  anchorX: number;
  anchorY: number;
  /** One string per row; each character is a key in SIGN_PALETTE, or "." for clear. */
  rows: string[];
}

export const SIGN_PALETTE: Readonly<Record<string, string>> = {
  o: "#2a1810",
  h: "#e6b878",
  l: "#cf9a5e",
  m: "#b0713f",
  d: "#7a4727",
  p: "#8f5a33",
  q: "#5f3519",
  t: "#2a1810",
  n: "#4a3a30",
  g: "#4f8f33",
  G: "#7cb83e",
  s: "rgba(20, 12, 28, 0.3)",
};

/** A 5 by 7 block face for the capitals and the ampersand. Each row is five bits. */
const GLYPHS: Readonly<Record<string, readonly string[]>> = {
  A: ["01110", "10001", "10001", "11111", "10001", "10001", "10001"],
  B: ["11110", "10001", "10001", "11110", "10001", "10001", "11110"],
  C: ["01110", "10001", "10000", "10000", "10000", "10001", "01110"],
  D: ["11110", "10001", "10001", "10001", "10001", "10001", "11110"],
  E: ["11111", "10000", "10000", "11110", "10000", "10000", "11111"],
  F: ["11111", "10000", "10000", "11110", "10000", "10000", "10000"],
  G: ["01110", "10001", "10000", "10111", "10001", "10001", "01111"],
  H: ["10001", "10001", "10001", "11111", "10001", "10001", "10001"],
  I: ["01110", "00100", "00100", "00100", "00100", "00100", "01110"],
  J: ["00111", "00010", "00010", "00010", "00010", "10010", "01100"],
  K: ["10001", "10010", "10100", "11000", "10100", "10010", "10001"],
  L: ["10000", "10000", "10000", "10000", "10000", "10000", "11111"],
  M: ["10001", "11011", "10101", "10101", "10001", "10001", "10001"],
  N: ["10001", "11001", "10101", "10011", "10001", "10001", "10001"],
  O: ["01110", "10001", "10001", "10001", "10001", "10001", "01110"],
  P: ["11110", "10001", "10001", "11110", "10000", "10000", "10000"],
  Q: ["01110", "10001", "10001", "10001", "10101", "10010", "01101"],
  R: ["11110", "10001", "10001", "11110", "10100", "10010", "10001"],
  S: ["01111", "10000", "10000", "01110", "00001", "00001", "11110"],
  T: ["11111", "00100", "00100", "00100", "00100", "00100", "00100"],
  U: ["10001", "10001", "10001", "10001", "10001", "10001", "01110"],
  V: ["10001", "10001", "10001", "10001", "10001", "01010", "00100"],
  W: ["10001", "10001", "10001", "10101", "10101", "11011", "10001"],
  X: ["10001", "10001", "01010", "00100", "01010", "10001", "10001"],
  Y: ["10001", "10001", "01010", "00100", "00100", "00100", "00100"],
  Z: ["11111", "00001", "00010", "00100", "01000", "10000", "11111"],
  "&": ["01100", "10010", "10100", "01000", "10101", "10010", "01101"],
};

const GLYPH_W = 5;
const GLYPH_H = 7;
const SPACE_W = 3;
const GAP = 1;
const PAD_X = 5;
const PAD_Y = 4;
/** How far the plank's point reaches past its text. */
const TIP = 7;
const BOARD_H = GLYPH_H + PAD_Y * 2;
const BOARD_GAP = 2;
const POST_W = 6;
/** The post's height under the lowest plank, and the bit that stands above the highest. */
const LEG = 22;
const CAP = 3;
/** How many columns of the post a plank overlaps. */
const OVERLAP = 4;

/** Whether the face has every letter in this text. */
export function canLetter(text: string): boolean {
  return [...text].every((ch) => ch === " " || GLYPHS[ch] !== undefined);
}

function textWidth(text: string): number {
  let w = 0;
  for (const ch of text) w += (ch === " " ? SPACE_W : GLYPH_W) + GAP;
  return Math.max(0, w - GAP);
}

/** The width of a plank carrying this text. */
export function boardWidth(text: string): number {
  return textWidth(text) + PAD_X * 2 + TIP;
}

/** How many columns the point cuts off a plank's end on this row: all of them at the edges, none mid-height. */
function cutOff(row: number): number {
  const mid = (BOARD_H - 1) / 2;
  return Math.round((Math.abs(row - mid) * TIP) / mid);
}

export function paintSignpost(boards: readonly SignBoard[]): SignPixels {
  if (boards.length === 0) throw new Error("A signpost needs at least one board.");
  for (const board of boards) {
    if (!canLetter(board.text)) throw new Error(`No letters for "${board.text}".`);
  }
  const widest = Math.max(...boards.map((b) => boardWidth(b.text)));
  const margin = 1;
  const width = widest + POST_W - OVERLAP + margin * 2;
  const stack = boards.length * BOARD_H + (boards.length - 1) * BOARD_GAP;
  const height = CAP + stack + LEG + margin * 2;
  const cells: string[][] = Array.from({ length: height }, () => Array<string>(width).fill("."));
  const put = (x: number, y: number, ch: string) => {
    if (x >= 0 && x < width && y >= 0 && y < height) cells[y][x] = ch;
  };

  // The post sits on the side the planks point away from, so the planks read as sticking out of it.
  const pointsRight = boards[0].points === "right";
  const postX = margin + (pointsRight ? 0 : widest - OVERLAP);
  const top = margin;
  const foot = top + CAP + stack + LEG - 1;

  for (let y = top; y <= foot; y += 1) {
    for (let k = 0; k < POST_W; k += 1) {
      put(postX + k, y, k === 0 ? "p" : k >= POST_W - 2 ? "q" : "p");
    }
    // A little grain down the post.
    if (y % 5 === 2) put(postX + 2, y, "q");
  }
  for (let k = 0; k < POST_W; k += 1) put(postX + k, top, "m");
  put(postX, top, "h");
  put(postX + 1, top, "h");

  // Shadow and a couple of blades at the foot.
  for (let k = -3; k < POST_W + 3; k += 1) put(postX + k, foot + 0, k >= 0 && k < POST_W ? "q" : "s");
  for (const [dx, dy, ch] of [[-2, -1, "g"], [-2, -2, "G"], [-1, -1, "G"], [POST_W + 1, -1, "g"], [POST_W + 1, -2, "G"], [POST_W, -1, "G"]] as const) {
    put(postX + dx, foot + dy, ch);
  }

  boards.forEach((board, index) => {
    const w = boardWidth(board.text);
    const y0 = top + CAP + index * (BOARD_H + BOARD_GAP);
    const right = board.points === "right";
    // Every plank starts at the post and reaches out from it.
    const x0 = right ? postX + POST_W - OVERLAP : postX + OVERLAP - w;
    for (let r = 0; r < BOARD_H; r += 1) {
      const cut = cutOff(r);
      for (let c = 0; c < w; c += 1) {
        // The point: columns near the pointing end are dropped along a diagonal.
        const fromTip = right ? w - 1 - c : c;
        if (fromTip < cut) continue;
        const shade = r === 0 ? "h" : r === BOARD_H - 1 ? "d" : r < 3 ? "l" : r > BOARD_H - 4 ? "m" : "l";
        put(x0 + c, y0 + r, shade);
      }
    }
    // Wood grain: short darker dashes, set by hand so every plank looks the same run to run.
    for (const [gx, gy] of [[3, 2], [4, 2], [11, 12], [12, 12], [19, 3], [27, 11], [28, 11], [35, 3], [36, 3], [44, 12]] as const) {
      const x = x0 + (right ? gx : w - 1 - gx);
      if (cells[y0 + gy]?.[x] && cells[y0 + gy][x] !== ".") put(x, y0 + gy, "m");
    }
    // Nails at the post end.
    const nailX = right ? x0 + 2 : x0 + w - 3;
    put(nailX, y0 + 2, "n");
    put(nailX, y0 + BOARD_H - 3, "n");
    // The lettering.
    let pen = x0 + (right ? PAD_X : PAD_X + TIP);
    for (const ch of board.text) {
      if (ch === " ") {
        pen += SPACE_W + GAP;
        continue;
      }
      GLYPHS[ch].forEach((bits, gy) => {
        [...bits].forEach((bit, gx) => {
          if (bit === "1") put(pen + gx, y0 + PAD_Y + gy, "t");
        });
      });
      pen += GLYPH_W + GAP;
    }
  });

  // A hard dark outline round everything drawn, the shadow aside.
  const solid = (x: number, y: number) => x >= 0 && x < width && y >= 0 && y < height && cells[y][x] !== "." && cells[y][x] !== "s";
  const outlined = cells.map((row) => [...row]);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      if (cells[y][x] !== "." && cells[y][x] !== "s") continue;
      if (solid(x + 1, y) || solid(x - 1, y) || solid(x, y + 1) || solid(x, y - 1)) outlined[y][x] = "o";
    }
  }
  return {
    width,
    height,
    anchorX: postX + POST_W / 2,
    anchorY: foot + 1,
    rows: outlined.map((row) => row.join("")),
  };
}
