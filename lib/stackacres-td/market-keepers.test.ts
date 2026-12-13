import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { areaMapOf, daySeed, planDay, poseAt, type AreaSpecForRoutines } from "./npc-routine";
import { NPC_ROUTINES, NPC_STATIONS } from "./npc-schedules";

const city = areaMapOf(JSON.parse(readFileSync(join(process.cwd(), "public/stackacres-td/areas/city/area.json"), "utf8")) as AreaSpecForRoutines);

/** The player can only buy seed or sell stock while the keeper is at the stall, so the stall has to be
 *  staffed whenever someone is likely to be playing: from a new farm's 6 AM until well into the evening. */
describe("the market stall keepers", () => {
  const cases = [
    { name: "cora", stall: "cora-stall", from: 6, until: 21.5 },
    { name: "hank", stall: "hank-stall", from: 6, until: 20.5 },
  ];
  for (const { name, stall, from, until } of cases) {
    it(`${name} is at the stall all day, with no break and no late start`, () => {
      const spots = NPC_STATIONS[stall].spots;
      for (let day = 0; day < 14; day++) {
        const plan = planDay(NPC_ROUTINES[name], NPC_STATIONS, { city }, 3_600_000, daySeed(name, day), day);
        for (let hour = from; hour <= until; hour += 0.05) {
          const pose = poseAt(plan, hour);
          const near = spots.some((spot) => Math.hypot(pose.x - spot.x, pose.y - spot.y) < 60);
          expect(pose.indoors !== true && pose.area === "city" && near, `${name} day ${day} at ${hour.toFixed(2)}h is at ${pose.x.toFixed(0)},${pose.y.toFixed(0)}`).toBe(true);
        }
      }
    });
  }
});
