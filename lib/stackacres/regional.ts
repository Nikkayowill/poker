import { STACKACRES_CATALOGUE, type StackAcresCrop } from "./catalogue";

export const seasons = ["Spring", "Summer", "Autumn", "Winter"] as const;
export const regions = {
  valley: { name: "River Valley", temperatures: [15, 25, 14, 3], freight: 1, capacity: 12 },
  coast: { name: "Sun Coast", temperatures: [21, 31, 23, 16], freight: 4, capacity: 18 },
  hills: { name: "High Meadows", temperatures: [10, 19, 9, -4], freight: 2, capacity: 15 },
} as const;
export type Region = keyof typeof regions;

export function calendar(day: number) {
  const index = ((day % 56) + 56) % 56;
  const season = Math.floor(index / 14);
  return { season, name: seasons[season], date: index % 14 + 1 };
}

// Comfortable daytime temperatures in Celsius and principal supplier.
export const crops: Record<StackAcresCrop, readonly [number, number, Region]> = {
  wheat: [-5, 31, "valley"], carrot: [2, 26, "valley"], radish: [1, 26, "hills"],
  lettuce: [7, 20, "hills"], spinach: [-2, 19, "hills"], cabbage: [0, 21, "hills"],
  broccoli: [4, 21, "hills"], potato: [8, 22, "valley"], onion: [3, 27, "valley"],
  celery: [10, 22, "valley"], green_bean: [14, 28, "valley"], corn: [14, 32, "valley"],
  eggplant: [20, 32, "coast"], tomato: [17, 30, "coast"], pepper: [18, 33, "coast"],
  bell_pepper: [18, 30, "coast"],
};

export function comfortable(crop: StackAcresCrop, celsius: number) {
  const [low, high] = crops[crop];
  return celsius >= low && celsius <= high;
}

export function plantingWindow(crop: StackAcresCrop) {
  const suitable = seasons.filter((_, i) => comfortable(crop, regions.valley.temperatures[i]));
  return suitable.length === seasons.length ? "All year" : suitable.join(" / ");
}

// Price in the whole cycle at sowing, preserving the existing stored duration.
// Two unsuitable days cost one extra day. Short starter cycles have a grace day.
export function outdoorDays(crop: StackAcresCrop, day: number, base = STACKACRES_CATALOGUE[crop].growDays!) {
  let poor = 0;
  for (let i = 0; i < base; i++) {
    if (!comfortable(crop, regions.valley.temperatures[calendar(day + i).season])) poor++;
  }
  return base + Math.floor(poor / 2);
}
