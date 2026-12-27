/** Phaser re-sorts the whole display list on every depth write, even an equal one, so moving things set their depth
 *  through this. */
export function sortAt<T extends { depth: number; setDepth(value: number): T }>(object: T, depth: number): T {
  if (object.depth !== depth) object.setDepth(depth);
  return object;
}

/** Phaser triangulates an ellipse's outline every frame, at 64 points by default. Twelve looks the same on a 13 px
 *  shadow. */
export const SHADOW_SMOOTHNESS = 12;
