import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { cropFieldObstaclePlacements } from "@/lib/stackacres/crop-field-obstacles";
import { HOMESTEAD_MAP_HEIGHT, HOMESTEAD_MAP_WIDTH } from "@/lib/stackacres/homestead-ground";
import { greenhousePlacementProblem, greenhouseSquares, type GreenhouseGround, type GreenhouseSite } from "@/lib/stackacres/greenhouse-site";
import { findPath, tileKey } from "./movement";
import { areaMapOf, daySeed, planDay, poseAt, routineSpots, type AreaMap, type AreaSpecForRoutines } from "./npc-routine";
import { NPC_ROUTINES, NPC_STATIONS, scheduleFor } from "./npc-schedules";

const areaNames = [...new Set(Object.values(NPC_STATIONS).map((station) => station.area)), "homestead", "roadside"];
const areas: Record<string, AreaMap> = Object.fromEntries(
  areaNames.map((name) => [name, areaMapOf(JSON.parse(readFileSync(join(process.cwd(), "public/stackacres-td/areas", name, "area.json"), "utf8")) as AreaSpecForRoutines)]),
);
// A new farm: the wild land south and east of the yard is still overgrown.
for (const obstacle of cropFieldObstaclePlacements()) areas.homestead.grid.blocked.add(tileKey(obstacle.tx, obstacle.ty));

const EMPTY: GreenhouseGround = { beds: new Set(), fences: new Set(), animals: new Set(), buildings: new Set<string>() };
const open = (x: number, y: number) => !areas.homestead.grid.blocked.has(tileKey(Math.floor(x / 16), Math.floor(y / 16)));
const sites: GreenhouseSite[] = [];
for (let ty = 0; ty < HOMESTEAD_MAP_HEIGHT; ty++) {
  for (let tx = 0; tx < HOMESTEAD_MAP_WIDTH; tx++) {
    const site = { tx, ty };
    if (greenhousePlacementProblem(site, EMPTY) === null && greenhouseSquares(site).every((square) => open(square.tx * 16 + 8, square.ty * 16 + 8))) {
      sites.push(site);
    }
  }
}
const GREENHOUSE_STATIONS = ["ray-greenhouse", "ivy-greenhouse"];

describe("a farm with no Greenhouse", () => {
  it("gives Ray and Ivy no Greenhouse chore, on any day of the week", () => {
    for (const name of ["ray", "ivy"]) {
      const routine = NPC_ROUTINES[name];
      const steps = [...routine.steps, ...Object.values(routine.weekly ?? {}).flat()];
      for (const step of steps) expect(GREENHOUSE_STATIONS, `${name} at ${step?.hour}`).not.toContain(step?.station);
    }
    for (const station of GREENHOUSE_STATIONS) expect(NPC_STATIONS[station]).toBeUndefined();
  });

  it("still plans a whole day for them", () => {
    for (const name of ["ray", "ivy"]) {
      for (const day of [0, 1, 6]) {
        const plan = planDay(NPC_ROUTINES[name], NPC_STATIONS, areas, 3_600_000, daySeed(name, day), day);
        expect(plan.steps.length, `${name} day ${day}`).toBeGreaterThan(0);
      }
    }
  });

  it("is the schedule asked for with no site", () => {
    expect(scheduleFor(null).routines).toBe(NPC_ROUTINES);
  });
});

describe("a farm with a Greenhouse", () => {
  it("has places to stand wherever it may go", () => {
    expect(sites.length).toBeGreaterThan(4);
  });

  it("puts every spot inside the plan, on open ground, wherever it stands", () => {
    for (const site of sites) {
      const squares = new Set(greenhouseSquares(site).map(({ tx, ty }) => tileKey(tx, ty)));
      const { routines, stations } = scheduleFor(site);
      for (const name of ["ray", "ivy"]) {
        for (const { station, spot } of routineSpots(routines[name], stations)) {
          if (!GREENHOUSE_STATIONS.includes(station) && station !== "ivy-rest") continue;
          expect(open(spot.x, spot.y), `${station} at ${spot.x},${spot.y} for ${site.tx},${site.ty}`).toBe(true);
          expect(squares.has(tileKey(Math.floor(spot.x / 16), Math.floor(spot.y / 16))), `${station} at ${spot.x},${spot.y}`).toBe(true);
        }
      }
    }
  });

  it("gives Ray and Ivy their Greenhouse steps back, beside the plan", () => {
    const site = sites[Math.floor(sites.length / 2)];
    const { routines, stations } = scheduleFor(site);
    expect(routines.ray.steps.map((step) => step.station)).toContain("ray-greenhouse");
    expect(routines.ivy.steps.map((step) => step.station)).toContain("ivy-greenhouse");
    expect(stations["ivy-rest"].spots[0].x).toBe(site.tx * 16 + 18);
  });

  it("can be walked to, and walked through a whole day, from the yard", () => {
    for (const site of [sites[0], sites[Math.floor(sites.length / 2)], sites[sites.length - 1]]) {
      const { routines, stations } = scheduleFor(site);
      for (const name of ["ray", "ivy"]) {
        for (const { station, spot } of routineSpots(routines[name], stations)) {
          if (!GREENHOUSE_STATIONS.includes(station)) continue;
          const path = findPath(areas.homestead.grid, { x: 496, y: 344 }, spot);
          expect(path.at(-1), `${station} for ${site.tx},${site.ty}`).toEqual({ x: spot.x, y: spot.y });
        }
        const plan = planDay(routines[name], stations, areas, 3_600_000, daySeed(name, 3));
        let previous = poseAt(plan, 0);
        for (let s = 0; s < 24 * 3600; s += 2) {
          const pose = poseAt(plan, s / 3600);
          if (pose.area === previous.area && !(name === "ray" && pose.area === "barn")) {
            expect(Math.hypot(pose.x - previous.x, pose.y - previous.y), `${name} at ${(s / 3600).toFixed(2)}h`).toBeLessThanOrEqual(routines[name].speed * 1.08 * 2 + 0.5);
          }
          previous = pose;
        }
      }
    }
  }, 60_000);
});
