/**
 * The atlas's throw_up and wait_up frames have a rod baked over the hat.
 * Use tool-free farmer poses and draw the pole on the far side of the hand.
 * Frame IDs are shared by the standard farmer and every wardrobe sheet.
 */
export const NORTH_ROD_FRAMES = {
  aim: 5,
  cast: [25, 26, 27, 28, 29, 30, 31, 150],
  nibble: [150, 151, 152, 153, 154, 155],
  tension: [150, 151, 152, 153, 30, 31, 30, 31],
  reel: [150, 31, 30, 26, 25],
} as const;

function pose(gripY: number, x: number, y: number, bend: number) {
  return { gripY, tip: { x, y }, bend };
}

// Offsets from the feet. The right hand is at x=6. The tip sweeps out
// during the wind-up, springs forward on release and bows under tension.
const poses: Record<string, ReturnType<typeof pose>> = {
  5: pose(-7, 13, -26, 2),
  25: pose(-7, 16, -24, 2),
  26: pose(-7, 20, -19, 2),
  27: pose(-8, 18, -22, 3),
  28: pose(-9, 13, -27, 3),
  29: pose(-9, 10, -29, 4),
  30: pose(-9, 13, -27, 4),
  31: pose(-8, 11, -26, 4),
  150: pose(-7, 10, -26, 3),
  151: pose(-7, 10, -26, 3),
  152: pose(-7, 10, -25, 3),
  153: pose(-8, 10, -26, 3),
  154: pose(-7, 10, -26, 3),
  155: pose(-7, 10, -25, 3),
};

export function northRodPose(frame: string | number) {
  return poses[frame] ?? null;
}

/** Integer steps keep the tip of the painted rod and the line on the same pixel. */
export function northRodPixels(frame: string | number, paint: (x: number, y: number, colour: number) => void) {
  const rod = northRodPose(frame);
  if (!rod) return;
  const { gripY, tip, bend } = rod;
  const length = gripY - tip.y;
  const ink = 0x39344a;
  for (let row = 0; row <= length; row++) {
    const t = row / length;
    const x = Math.round(6 + (tip.x - 6) * t + 4 * bend * t * (1 - t));
    const y = gripY - row;
    paint(x - 1, y, ink);
    paint(x, y, row === length ? 0xffe2a4 : row < 4 ? 0x995338 : row % 6 ? 0xe8af71 : 0x925047);
    paint(x + 1, y, ink);
  }
  // Brass reel beside the knuckles.
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) paint(9 + dx, gripY - 2 + dy, dx || dy ? ink : 0xffcd69);
  }
}
