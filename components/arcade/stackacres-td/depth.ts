/**
 * Phaser queues a sort of the whole display list on every depth write, even
 * when the value is the same. A walker placed each frame therefore re-sorted
 * the scene each frame. Anything that moves sets its depth through this, so
 * the sort only runs when something actually changed rows.
 */
export function sortAt<T extends { depth: number; setDepth(value: number): T }>(object: T, depth: number): T {
  if (object.depth !== depth) object.setDepth(depth);
  return object;
}

/**
 * Points in a ground shadow's outline. Phaser triangulates an ellipse's whole
 * outline every frame it is drawn, 64 points by default. A shadow 13 px wide
 * looks the same with 12.
 */
export const SHADOW_SMOOTHNESS = 12;
