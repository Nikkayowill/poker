export type SoundEffect =
  | "ui"
  | "select"
  | "toggle"
  | "game-on"
  | "deal"
  | "card"
  | "flop"
  | "chips"
  | "fold"
  | "check"
  | "call"
  | "raise"
  | "all-in"
  | "win"
  | "win-modest"
  | "lose"
  | "timeout"
  | "your-turn"
  | "clear"
  | "combo";

export const SOUND_FILES: Record<SoundEffect, string | null> = {
  ui: "/sounds/UI_Click.mp3",
  select: "/sounds/UI_Select.mp3",
  toggle: "/sounds/UI_Toggle.mp3",
  "game-on": "/sounds/Game_On.mp3",
  deal: "/sounds/freesound_community-flipcard-91468.mp3",
  card: "/sounds/freesound_community-flipcard-91468.mp3",
  flop: "/sounds/playing-card-flipped-over-epic-stock-media-1-00-00.mp3",
  chips: "/sounds/bigsoundbank-poker-chips-4-0945.mp3",
  fold: "/sounds/oxidvideos-taking-playing-card-3-522513.mp3",
  check: "/sounds/freesound_community-knocking-wood-61988.mp3",
  call: "/sounds/oxidvideos-placing-poker-chips-522515.mp3",
  raise: "/sounds/oxidvideos-placing-poker-chips-522521.mp3",
  "all-in": "/sounds/All_In.mp3",
  win: "/sounds/freesound_community-crowd-cheer-ii-6263.mp3",
  "win-modest": "/sounds/Winning_a_regular_pot_trimmed.mp3",
  "your-turn": "/sounds/Your_Turn.mp3",
  lose: null,
  timeout: "/sounds/TimeBank.mp3",
  clear: "/sounds/Ante_Select.mp3",
  combo: "/sounds/bigsoundbank-poker-chips-4-0945.mp3",
};

const FILE_LEVEL_DB: Record<string, number> = {
  "/sounds/All_In.mp3": -21.9,
  "/sounds/Game_On.mp3": -25.6,
  "/sounds/Ante_Select.mp3": -23.3,
  "/sounds/UI_Click.mp3": -16.8,
  "/sounds/UI_Select.mp3": -23.9,
  "/sounds/UI_Toggle.mp3": -25.6,
  "/sounds/TimeBank.mp3": -20.4,
  "/sounds/Your_Turn.mp3": -20.8,
  "/sounds/bigsoundbank-poker-chips-4-0945.mp3": -21.4,
  "/sounds/freesound_community-crowd-cheer-ii-6263.mp3": -16.3,
  "/sounds/freesound_community-flipcard-91468.mp3": -28.2,
  "/sounds/freesound_community-knocking-wood-61988.mp3": -23.5,
  "/sounds/freesound_community-screen-tap-38717.mp3": -25.8,
  "/sounds/oxidvideos-placing-poker-chips-522515.mp3": -19.3,
  "/sounds/oxidvideos-placing-poker-chips-522521.mp3": -21.5,
  "/sounds/oxidvideos-taking-playing-card-3-522513.mp3": -29.2,
  "/sounds/playing-card-flipped-over-epic-stock-media-1-00-00.mp3": -31.6,
  "/sounds/Winning_a_regular_pot_trimmed.mp3": -21.9,
};

const EFFECT_TARGET_DB: Record<SoundEffect, number> = {
  win: -24,
  "win-modest": -26,
  // The bets, in the order they deserve attention.
  "all-in": -26,
  raise: -29,
  call: -31,
  chips: -36,
  flop: -31.6,
  fold: -33,
  deal: -33,
  card: -33,
  check: -32,
  "your-turn": -28,
  "game-on": -28,
  // Housekeeping. Should never compete with the table.
  ui: -36,
  select: -34,
  toggle: -38,
  lose: -30,
  timeout: -30,
  clear: -24,
  combo: -22,
};

export function soundGain(effect: SoundEffect): number {
  const src = SOUND_FILES[effect];
  if (!src) return 0;
  const fileDb = FILE_LEVEL_DB[src];
  if (fileDb === undefined) return 1;
  return Math.min(1, 10 ** ((EFFECT_TARGET_DB[effect] - fileDb) / 20));
}

export const AUDIBLE_EFFECTS = (Object.keys(SOUND_FILES) as SoundEffect[])
  .filter((effect) => SOUND_FILES[effect] !== null);

/** The sounds a screen without a table can make. Priming everything pulled ~450KB on a phone's first tap. */
export const CHROME_EFFECTS: readonly SoundEffect[] = ["ui", "select", "toggle", "game-on"];

export const SOUND_REPEAT: Partial<Record<SoundEffect, { times: number; gapMs: number }>> = {
  check: { times: 2, gapMs: 190 },
};

export const SOUND_LEVELS_FOR_TEST = { FILE_LEVEL_DB, EFFECT_TARGET_DB };
