import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { mulberry32 } from "@/lib/seeded-random";
import { tileKey } from "./movement";
import { areaMapOf } from "./npc-routine";
import { petCanWalk, petFits } from "./pet-ground";

const farm = areaMapOf(JSON.parse(readFileSync(join(process.cwd(), "public/stackacres-td/areas/homestead/area.json"), "utf8"))).grid;
const open = (x: number, y: number) => !farm.blocked.has(tileKey(Math.floor(x / farm.tile), Math.floor(y / farm.tile)));
const YARD = { x: 176, y: 324, w: 624, h: 124 };
const WELL = { x: 240, y: 384, w: 16, h: 16 };
const PETS = [["cat", 25], ["dog", 32]] as const;

describe.each(PETS)("the %s in the yard", (_breed, width) => {
  it("never puts its side through the well", () => {
    const random = mulberry32(3);
    const spot = () => ({ x: 190 + random() * 120, y: 370 + random() * 45 });
    let walks = 0;
    for (let i = 0; i < 4000; i++) {
      const from = spot();
      const to = spot();
      if (!petFits(from, width, false, open) || !petCanWalk(from, to, width, false, open)) continue;
      walks += 1;
      for (let t = 0; t <= 1; t += 0.02) {
        const x = from.x + (to.x - from.x) * t;
        const y = from.y + (to.y - from.y) * t;
        const inRow = y >= WELL.y + 1 && y < WELL.y + WELL.h - 1;
        expect(Math.abs(x - WELL.x - 8) < 8 && y > WELL.y + WELL.h && y < WELL.y + WELL.h + 9).toBe(false);
        expect(inRow && x + width / 2 > WELL.x + 1 && x - width / 2 < WELL.x + WELL.w - 1).toBe(false);
      }
    }
    expect(walks).toBeGreaterThan(300);
  });

  it("still has the run of the yard", () => {
    const random = mulberry32(8);
    let at = { x: 296, y: 366 };
    const reached = new Set<number>();
    for (let i = 0; i < 6000; i++) {
      const angle = random() * Math.PI * 2;
      const far = 12 + random() * 56;
      const to = { x: at.x + Math.cos(angle) * far, y: at.y + Math.sin(angle) * far };
      if (to.x < YARD.x + 4 || to.y < YARD.y + 4 || to.x > YARD.x + YARD.w - 4 || to.y > YARD.y + YARD.h - 4) continue;
      if (!petCanWalk(at, to, width, false, open)) continue;
      at = to;
      reached.add(Math.floor((at.x - YARD.x) / 104));
    }
    expect(reached.size).toBeGreaterThanOrEqual(5);
  });

  it("walks off something set down on top of it", () => {
    const beside = { x: WELL.x + WELL.w + 3, y: 392 };
    expect(petFits(beside, width, false, open)).toBe(false);
    expect(petCanWalk(beside, { x: beside.x + 30, y: 392 }, width, false, open)).toBe(true);
  });
});
