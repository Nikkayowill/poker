import { isHexColour } from "./tint";
import type { WardrobeItem } from "./types";

export function colourAllowed(item: Pick<WardrobeItem, "colours" | "tint">, colour: unknown): colour is string {
  if (typeof colour !== "string") return false;
  return item.colours.includes(colour) || (item.tint === true && isHexColour(colour));
}
