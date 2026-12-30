import { machineItemLabel, type MachineItemId } from "../machine-items";

/** "the meat pie": one of something, as it reads inside a sentence. */
export function giftWords(item: MachineItemId): string {
  return `the ${machineItemLabel(item, 1).replace(/^1 /, "").toLowerCase()}`;
}
