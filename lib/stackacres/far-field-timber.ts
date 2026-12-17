// Permanent groves on wild ground. Independent of the one-time clearing
// deal so adding timber never moves an obstacle on an existing farm.
const groves = [
  [[7, 9], [10, 11], [13, 10], [12, 13], [16, 7], [20, 8], [22, 11]],
  [[27, 7], [30, 9], [26, 11], [32, 13], [35, 10]],
  [[5, 25], [8, 26], [6, 30], [4, 32], [6, 35], [12, 37]],
  [[32, 23], [35, 25], [31, 28], [32, 31], [29, 34]],
  [[54, 19], [57, 21], [61, 18], [62, 21], [67, 20], [70, 23]],
  [[42, 37], [46, 36], [48, 39], [51, 40], [43, 43], [40, 44]],
  [[29, 46], [32, 47], [28, 51], [33, 52], [36, 50], [40, 53]],
  [[49, 48], [52, 46], [54, 49], [57, 52], [60, 50], [62, 52]],
];

export const FAR_FIELD_TIMBER = groves.flat().map(([tx, ty]) => ({
  tx, ty, id: `far-${tx}-${ty}`, kind: "tree" as const, x: tx * 16 + 8, y: ty * 16 + 12,
}));
