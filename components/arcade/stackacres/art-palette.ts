/** The farm mini-games' colours: lit, half-lit and darkest tone of each material. */
export const RAMPS = {
  grass: { top: "#84dc11", side: "#4d9d08", rim: "#295c05" },
  straw: { top: "#efd98a", side: "#d4ba63", rim: "#a8913f" },
  wood: { top: "#dd9a4a", side: "#b8762c", rim: "#79491b" },
  cream: { top: "#f8f1dc", side: "#e0d4b2", rim: "#b9a87e" },
  roof: { top: "#f05c42", side: "#ce3f2c", rim: "#9c2b1c" },
  water: { top: "#63c8e8", side: "#3fa6cc", rim: "#2a7e9e" },
  pine: { top: "#439f57", side: "#2c7a3f", rim: "#163f21" },
  chalk: { top: "#ffffff", side: "#eae6dc", rim: "#b9b3a5" },
  hide: { top: "#9a7048", side: "#7a5634", rim: "#563a22" },
  gold: { top: "#ffd75e", side: "#e5b02c", rim: "#a87b12" },
  iron: { top: "#5c5851", side: "#454138", rim: "#2b2822" },
} as const;

/** The same colour as the number Phaser Graphics wants. */
export function hex(colour: string): number {
  return Number.parseInt(colour.slice(1), 16);
}
