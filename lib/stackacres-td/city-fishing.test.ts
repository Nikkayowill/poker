import { readFileSync } from "node:fs";
import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { CITY_BANKS, bankReach } from "./city-fishing";
import { bobberSpot, castReach } from "./fishing-cast";
import { areaMapOf } from "./npc-routine";
import { scheduleFor } from "./npc-schedules";

const ASSETS = "public/stackacres-td/areas/city";

interface CityArea {
  width: number;
  height: number;
  tile: number;
  blocked: [number, number][];
  props: { blocks?: [number, number][] }[];
  exits: never[];
  water: { x: number; y: number; w: number; h: number };
}

async function loadCity() {
  const area = JSON.parse(readFileSync(`${ASSETS}/area.json`, "utf8")) as CityArea;
  const { data, info } = await sharp(`${ASSETS}/water.png`).raw().toBuffer({ resolveWithObject: true });
  // Red is where the water shows (two mask px to a map unit, from the water box's corner).
  const inWater = (x: number, y: number): boolean => {
    const px = Math.floor((x - area.water.x) * 2);
    const py = Math.floor((y - area.water.y) * 2);
    if (px < 0 || py < 0 || px >= info.width || py >= info.height) return false;
    return data[(py * info.width + px) * info.channels] > 127;
  };
  return { area, inWater };
}

describe("the City's fishing banks", () => {
  it("stand on open ground", async () => {
    const { area } = await loadCity();
    const map = areaMapOf({ ...area, indoor: false } as unknown as Parameters<typeof areaMapOf>[0]);
    for (const { anchor } of CITY_BANKS) {
      const tx = Math.floor(anchor.x / area.tile);
      const ty = Math.floor(anchor.y / area.tile);
      expect(map.grid.blocked.has(`${tx},${ty}`), `bank at ${anchor.x},${anchor.y}`).toBe(false);
    }
  });

  it("face water, and every cast from them lands in it", async () => {
    const { inWater } = await loadCity();
    for (const bank of CITY_BANKS) {
      for (let power = 0; power <= 1.0001; power += 0.1) {
        const reach = bankReach(bank, castReach(power));
        const spot = bobberSpot(bank.anchor, bank.side, reach);
        expect(inWater(spot.x, spot.y), `bank ${bank.anchor.x},${bank.anchor.y} at power ${power.toFixed(1)} lands ${spot.x},${spot.y}`).toBe(true);
      }
    }
  });

  it("are where the townsfolk fish, facing the same way", () => {
    const spots = Object.values(scheduleFor(null).stations)
      .filter((station) => station.area === "city")
      .flatMap((station) => station.spots)
      .filter((spot) => spot.chore === "fish");
    expect(spots.length).toBeGreaterThan(0);
    for (const spot of spots) {
      const bank = CITY_BANKS.find((each) => Math.hypot(each.anchor.x - spot.x, each.anchor.y - spot.y) <= 30);
      expect(bank, `a fishing spot at ${spot.x},${spot.y} is on a bank`).toBeDefined();
      expect(spot.facing).toBe(bank?.side);
    }
  });
});
