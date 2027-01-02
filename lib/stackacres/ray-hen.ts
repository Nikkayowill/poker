/** Save-wide receipts. The client never decides whether the farm gets a bird. */
export const RAY_SUPPER = "ray-supper";
export const RAY_HEN = "ray-hen";
export type RayHenStage = "home" | "asked" | "given";

export function rayHenStage(asked: number, given: number): RayHenStage {
  return given > 0 ? "given" : asked > 0 ? "asked" : "home";
}
