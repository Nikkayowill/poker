/** Product-specific dough work. The server scores coordinates, never a client-supplied grade. */
import type { DishId } from "./restaurant-menu";

export type DoughPoint = { x: number; y: number };
export const HANDS_PROTOCOL = 100;
export const GLAZE_PROTOCOL = 101;
export const GLAZES = [
  { name: "Vanilla", colour: "#fff0c9" }, { name: "Rose", colour: "#efa5b8" },
  { name: "Lavender", colour: "#c7b0e8" }, { name: "Mint", colour: "#a9d5bc" },
  { name: "Sky", colour: "#a9d4ee" }, { name: "Cocoa", colour: "#9b6959" },
  { name: "Peach", colour: "#f6bf90" },
] as const;
export const DOUGH_RADIUS = 22;
export const MAX_PERSONAL_TOPPINGS = 8;
export const BISCUIT_CENTRES: readonly DoughPoint[] = [54, 117].flatMap(y => [105, 195].map(x => ({ x, y })));

export function doughWork(dish: DishId): { verb: string; hint: string; points: DoughPoint[] } {
  if (dish === "bread") return {
    verb: "Roll the loaf", hint: "Drag along each flour trail to stretch and fold the dough.",
    points: [60, 90, 120].flatMap(y => [{ x: 85, y }, { x: 215, y }]),
  };
  if (dish === "biscuits") return {
    verb: "Cut the biscuits", hint: "Press each cutter into the dough. Keep the cuts centred.",
    points: [...BISCUIT_CENTRES],
  };
  const cake = dish === "cake";
  return {
    verb: cake ? "Whisk the batter" : "Crimp the crust",
    hint: cake ? "Drag clockwise around the bowl to work the lumps out." : "Press around the rim to seal the filling inside.",
    points: Array.from({ length: 8 }, (_, i) => {
      const angle = -Math.PI / 2 + i * Math.PI / 4;
      return { x: Math.round(150 + Math.cos(angle) * (cake ? 65 : 100)), y: Math.round(90 + Math.sin(angle) * (cake ? 43 : 60)) };
    }),
  };
}

export function doughScore(dish: DishId, points: readonly DoughPoint[]): number {
  const targets = doughWork(dish).points;
  return points.reduce((score, point, i) => {
    const target = targets[i];
    return score + (target ? Math.max(0, 1 - Math.max(0, Math.hypot(point.x - target.x, point.y - target.y) - DOUGH_RADIUS) / (DOUGH_RADIUS * 2)) : 0);
  }, 0) / targets.length;
}

export function validDoughPoints(points: readonly DoughPoint[]): boolean {
  return points.every(({ x, y }) => Number.isSafeInteger(x) && Number.isSafeInteger(y) && x >= 0 && x <= 300 && y >= 0 && y <= 180);
}

/** Extra decoration belongs on food, including the separate biscuits rather than their tray. */
export function onPastry({ x, y }: DoughPoint, dish?: DishId): boolean {
  if (dish === "biscuits") return BISCUIT_CENTRES.some(centre => ((x - centre.x) / 37) ** 2 + ((y - centre.y) / 25) ** 2 <= 1);
  return ((x - 150) / 110) ** 2 + ((y - 82) / 55) ** 2 <= 1;
}
