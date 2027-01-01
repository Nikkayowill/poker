import { isHexColour } from "./tint";
import type { WardrobeItem } from "./types";

export function colourAllowed(item: WardrobeItem, colour: unknown): colour is string {
  if (typeof colour !== "string") return false;
  return item.colours.includes(colour) || (item.tint === true && isHexColour(colour));
}
