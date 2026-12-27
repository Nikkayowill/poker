/** Purchases the player cannot see the effect of yet. */

export const UNBUILT_CUTTERS: readonly string[] = ["scythe", "mower"];

export function isUnbuiltCutter(id: string): boolean {
  return UNBUILT_CUTTERS.includes(id);
}
