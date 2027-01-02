import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { preparePaths, tileKey } from "./movement";
import { offTheRoad } from "./town-car";
import { areaMapOf, daySeed, ownStations, planDay, poseAt, stepsFor, type AreaMap, type AreaSpecForRoutines } from "./npc-routine";
import { NPC_ROUTINES, NPC_STATIONS, scheduleFor } from "./npc-schedules";
import { STACKACRES_HOUR_MS } from "@/lib/stackacres/clock";
import { VISITORS, VISIT_TO } from "@/lib/stackacres/visitors";
import { GATHERINGS } from "@/lib/stackacres/gatherings";
import { INSTITUTION_IDS } from "@/lib/stackacres/institutions";
import { FRESH_REVIVAL, REVIVAL_MAX_STAGE, type RevivalStages } from "@/lib/stackacres/revival";
import { PAIR_STORIES } from "./town-pairs";
import { closedForGathering, DRESSING, dressingTiles } from "./gathering-dressing";
import { YARD_DECOR } from "@/lib/stackacres/yard-decor";
import { cropFieldObstaclePlacements } from "@/lib/stackacres/crop-field-obstacles";

const areaNames = [...new Set(Object.values(NPC_STATIONS).map((station) => station.area)), "homestead", "roadside"];
const areas: Record<string, AreaMap> = Object.fromEntries(
  areaNames.map((name) => {
    const file = join(process.cwd(), "public/stackacres-td/areas", name, "area.json");
    return [name, areaMapOf(JSON.parse(readFileSync(file, "utf8")) as AreaSpecForRoutines)];
  }),
);
for (const { tx, ty } of cropFieldObstaclePlacements()) areas.homestead.grid.blocked.add(tileKey(tx, ty));

const openAt = (area: string, x: number, y: number) => {
  const { grid } = areas[area];
  const [tx, ty] = [Math.floor(x / grid.tile), Math.floor(y / grid.tile)];
  return tx >= 0 && ty >= 0 && tx < grid.width && ty < grid.height && !grid.blocked.has(tileKey(tx, ty));
};

const FULL_REVIVAL = Object.fromEntries(INSTITUTION_IDS.map((id) => [id, REVIVAL_MAX_STAGE])) as RevivalStages;
const OWN = ownStations(NPC_ROUTINES, NPC_STATIONS, areas, closedForGathering);

describe("Ray's retirement", () => {
  const retired = scheduleFor(null, true);
  const own = ownStations(retired.routines, retired.stations, areas, closedForGathering).get("ray")!;
  const plan = (day: number, rainy = false) =>
    planDay(retired.routines.ray, own, areas, STACKACRES_HOUR_MS, daySeed("ray", day), day, rainy, FRESH_REVIVAL, 4);

  it("lives in town after the gift and still sings on Sundays", () => {
    expect(poseAt(plan(1), 3)).toMatchObject({ area: "city", indoors: true });
    expect(poseAt(plan(1), 10)).toMatchObject({ area: "city", doing: "sit" });
    expect(plan(0).steps.map(step => step.name)).toContain("ray-church");
    expect(scheduleFor({ tx: 12, ty: 34 }, true).routines.ray.steps).toEqual(retired.routines.ray.steps);
    expect(scheduleFor(null).routines.ray.steps.at(-1)?.station).toBe("ray-home");
  });

  it("visits the hens on dry Wednesday evenings, even after teaching the call", () => {
    for (let day = 0; day < 7; day++) {
      const today = plan(day);
      expect(today.steps.some(step => step.station.area === "homestead")).toBe(day === 3);
      expect(poseAt(today, 23.9)).toMatchObject({ area: "city", indoors: true });
      expect(plan(day, true).steps.every(step => step.station.area === "city")).toBe(true);
    }
    expect(poseAt(plan(3), 18)).toMatchObject({ area: "homestead" });
  });
});

describe("Umar's shelter round", () => {
  const town = { ...areas, city: { ...areas.city, route: preparePaths(offTheRoad(areas.city.grid)) } };
  const planFor = (day: number, shelter: number, { visiting = false, rainy = false, chapters = 0 } = {}) =>
    planDay(NPC_ROUTINES.uma, OWN.get("uma")!, town, STACKACRES_HOUR_MS, daySeed("uma", day), day, rainy, { ...FRESH_REVIVAL, shelter }, chapters, visiting);

  // Sample every 100 real milliseconds, including station changes and the walk home.
  function walkedAreas(plan: ReturnType<typeof planDay>) {
    let previous = poseAt(plan, 0);
    const route = [previous.area];
    let longest = 0;
    for (let ms = 100; ms <= plan.dayMs; ms += 100) {
      const pose = poseAt(plan, ms / STACKACRES_HOUR_MS);
      if (pose.area !== previous.area) route.push(pose.area);
      else longest = Math.max(longest, Math.hypot(pose.x - previous.x, pose.y - previous.y));
      previous = pose;
    }
    expect(longest).toBeLessThanOrEqual(Math.max(...plan.steps.map((step) => step.speed)) / 10 + 0.001);
    return route;
  }

  it.each([[1, "uma-allotments"], [2, "uma-beds"]] as const)("walks the round on day %i via %s before and after each repair", (day, garden) => {
    for (let stage = 0; stage <= REVIVAL_MAX_STAGE; stage++) {
      const plan = planFor(day, stage);
      expect(walkedAreas(plan)).toEqual(["city"]);
      const stops = plan.steps.map((step) => step.name);
      expect(stops[1]).toBe(garden);
      expect(stops.filter((name) => name.startsWith("uma-shelter"))).toEqual(stage < 2 ? [] : ["uma-shelter", "uma-shelter-2"]);
      expect(stops.at(-1)).toBe("uma-home");
      for (const step of plan.steps) {
        const arrival = step.startMs + step.travelMs;
        expect(arrival).toBeLessThan(step.endMs);
        const midway = poseAt(plan, (step.startMs + step.travelMs / 2) / STACKACRES_HOUR_MS);
        const carry = step.name === garden ? "watering-can" : step.name === "uma-shelter" ? "crate" : undefined;
        expect(midway.carrying, `stage ${stage}, walking to ${step.name}`).toBe(carry);
        const there = poseAt(plan, (arrival + 1) / STACKACRES_HOUR_MS);
        expect(there.carrying).toBeUndefined();
        expect(there).toMatchObject({ area: "city", x: step.station.spots[0].x, y: step.station.spots[0].y });
      }

      const hours = stepsFor(NPC_ROUTINES.uma, day, false, { ...FRESH_REVIVAL, shelter: stage }).map((step) => step.hour);
      expect(hours).toEqual([7, 9.5, stage < 2 ? 12 : 11.5, 14.5, 17, 19.5]);
    }
  });

  it("leaves both items behind for a farm visit and walks back through Country Road for the evening", () => {
    const visit = planFor(2, 2, { visiting: true, chapters: 4 });
    expect(walkedAreas(visit)).toEqual(["city", "roadside", "homestead", "roadside", "city"]);
    expect(visit.steps.map((step) => step.name)).toEqual(["uma-yard", "uma-visit", "uma-bench", "uma-shelter-2", "uma-home"]);
    expect(visit.steps.some((step) => step.carry)).toBe(false);
    expect(visit.steps[1].travel.map((leg) => leg.area)).toEqual(["city", "roadside", "homestead"]);
    expect(visit.steps[2].travel.map((leg) => leg.area)).toEqual(["homestead", "roadside", "city"]);
    expect(poseAt(visit, 12)).toMatchObject({ area: "homestead", doing: "idle" });
    expect(poseAt(visit, 18).area).toBe("city");
    const rain = planFor(2, 2, { visiting: true, rainy: true });
    expect(rain.steps.map((step) => step.carry)).toEqual([undefined, "watering-can", "crate", undefined, undefined, undefined]);
    expect(walkedAreas(rain)).toEqual(["city"]);
  });

  it("keeps church and gatherings ahead of the shelter walks", () => {
    const church = planFor(7, 2);
    expect(church.steps[1].name).toBe("uma-church-90");
    expect(church.steps.some((step) => step.carry)).toBe(false);
    const river = planFor(27, 2);
    expect(river.steps[2].name).toBe("uma-gathering-river");
    expect(river.steps[2].carry).toBeUndefined();
    expect(planFor(27, 2, { rainy: true }).steps[2]).toMatchObject({ name: "uma-shelter", carry: "crate" });
  });
});

describe("the townsfolk's routines", () => {
  it.each(Object.keys(NPC_ROUTINES))("%s walks the whole day without stepping onto anything, or jumping", (name) => {
    const routine = NPC_ROUTINES[name];
    const plan = planDay(routine, OWN.get(name)!, areas, 3_600_000);
    let previous = poseAt(plan, 0);
    for (let s = 0; s < 24 * 3600; s += 10) {
      const pose = poseAt(plan, s / 3600);
      const when = `${name} in ${pose.area} at ${(s / 3600).toFixed(3)}h`;
      if (pose.area === previous.area) {
        expect(Math.hypot(pose.x - previous.x, pose.y - previous.y), when).toBeLessThanOrEqual(routine.speed * 10 + 0.5);
      }
      // A smoothed walk may run exactly along the edge of a blocked tile.
      expect([[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => openAt(pose.area, pose.x + dx, pose.y + dy)), when).toBe(true);
      previous = pose;
    }
  });

  it("walks Elsie's day at her own spot by the bakery without stepping onto anything, or jumping", () => {
    const routine = NPC_ROUTINES.elsie;
    const plan = planDay(routine, OWN.get("elsie")!, areas, 3_600_000, undefined, 2, false, undefined, routine.settled!.chapter);
    let previous = poseAt(plan, 0);
    const stood = new Set<string>();
    for (let s = 0; s < 24 * 3600; s += 10) {
      const pose = poseAt(plan, s / 3600);
      expect(Math.hypot(pose.x - previous.x, pose.y - previous.y), `at ${(s / 3600).toFixed(3)}h`).toBeLessThanOrEqual(routine.speed * 10 + 0.5);
      expect([[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => openAt(pose.area, pose.x + dx, pose.y + dy)), `at ${(s / 3600).toFixed(3)}h`).toBe(true);
      if (pose.doing !== "walk") stood.add(`${Math.round(pose.x)},${Math.round(pose.y)}`);
      previous = pose;
    }
    expect([...stood].some((at) => at.startsWith("178"))).toBe(true);
  });

  it.each([...VISITORS])("%s walks out to the farm gate and home again without stepping onto anything, or jumping", (name) => {
    const routine = NPC_ROUTINES[name];
    const plan = planDay(routine, OWN.get(name)!, areas, STACKACRES_HOUR_MS, undefined, 2, false, undefined, 0, true);
    let previous = poseAt(plan, 0);
    let atGate: number | null = null;
    let leftFarm: number | null = null;
    for (let s = 0; s < 24 * 3600; s += 20) {
      const hour = s / 3600;
      const pose = poseAt(plan, hour);
      const when = `${name} in ${pose.area} at ${hour.toFixed(3)}h`;
      if (pose.area === previous.area) expect(Math.hypot(pose.x - previous.x, pose.y - previous.y), when).toBeLessThanOrEqual((routine.speed * 20 * 3_600_000) / STACKACRES_HOUR_MS + 0.5);
      expect([[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => openAt(pose.area, pose.x + dx, pose.y + dy)), when).toBe(true);
      if (pose.area === "homestead" && pose.doing !== "walk") atGate ??= hour;
      if (atGate !== null && pose.area === "city") leftFarm ??= hour;
      previous = pose;
    }
    // There by late morning with time to be found, and back in town well before bed.
    expect(atGate, `${name} reaches the gate`).not.toBeNull();
    expect(atGate!).toBeLessThan(VISIT_TO - 1);
    expect(leftFarm, `${name} gets home`).not.toBeNull();
    expect(leftFarm!).toBeLessThan(19);
  });

  it("brings every pair of friends within talking distance of each other, some day of the month", () => {
    const never: string[] = [];
    for (const { a, b } of PAIR_STORIES) {
      let met = false;
      for (let day = 0; day < 28 && !met; day++) {
        const [first, second] = [a, b].map((name) => planDay(NPC_ROUTINES[name], OWN.get(name)!, areas, STACKACRES_HOUR_MS, daySeed(name, day), day));
        for (let hour = 5; hour < 22 && !met; hour += 0.1) {
          const [one, other] = [poseAt(first, hour), poseAt(second, hour)];
          met = one.area === other.area && !one.indoors && !other.indoors && one.doing !== "walk" && other.doing !== "walk" && Math.hypot(one.x - other.x, one.y - other.y) < 64;
        }
      }
      if (!met) never.push(`${a} and ${b}`);
    }
    expect(never).toEqual([]);
  });

  describe.each(GATHERINGS.map((gathering) => [gathering.id, gathering] as const))("on the day of the %s gathering", (_, gathering) => {
    const people = Object.keys(NPC_ROUTINES);
    // The square as it is that day: the tables, fires and the rest stand where people could otherwise walk.
    const dressed: Record<string, AreaMap> = { ...areas, city: { ...areas.city, grid: { ...areas.city.grid, blocked: new Set([...areas.city.grid.blocked, ...dressingTiles(gathering.id).map(({ tx, ty }) => tileKey(tx, ty))]) } } };
    const openAt = (area: string, x: number, y: number) => {
      const { grid } = dressed[area];
      const [tx, ty] = [Math.floor(x / grid.tile), Math.floor(y / grid.tile)];
      return tx >= 0 && ty >= 0 && tx < grid.width && ty < grid.height && !grid.blocked.has(tileKey(tx, ty));
    };
    const plans = new Map(people.map((name) => [name, planDay(NPC_ROUTINES[name], OWN.get(name)!, dressed, STACKACRES_HOUR_MS, daySeed(name, gathering.day), gathering.day)]));

    it("is set out on open ground that nobody stands on any other day, with room to stand beside every piece", () => {
      const tiles = dressingTiles(gathering.id);
      const closed = new Set(tiles.map(({ tx, ty }) => tileKey(tx, ty)));
      expect(closed.size).toBe(tiles.length);
      for (const { tx, ty } of tiles) expect(areas.city.grid.blocked.has(tileKey(tx, ty)), `${tx},${ty} is free to build on`).toBe(false);
      for (const { kind } of DRESSING[gathering.id].pieces) expect(YARD_DECOR[kind], kind).toBeDefined();
      for (const [name, mine] of OWN) {
        for (const [key, station] of Object.entries(mine)) {
          if (station.area !== "city" || (station.on && station.on !== gathering.id)) continue;
          for (const spot of station.spots) expect(closed.has(tileKey(Math.floor(spot.x / 16), Math.floor(spot.y / 16))), `${name} at ${key}`).toBe(false);
        }
      }
      for (const { x, y } of DRESSING[gathering.id].stand) expect(openAt("city", x, y), `standing at ${x},${y}`).toBe(true);
    });

    it("everyone gets through the whole day without stepping onto anything, or jumping", () => {
      for (const name of people) {
        const plan = plans.get(name)!;
        let previous = poseAt(plan, 0);
        for (let s = 0; s < 24 * 3600; s += 30) {
          const pose = poseAt(plan, s / 3600);
          const when = `${name} in ${pose.area} at ${(s / 3600).toFixed(3)}h`;
          if (pose.area === previous.area) expect(Math.hypot(pose.x - previous.x, pose.y - previous.y), when).toBeLessThanOrEqual((NPC_ROUTINES[name].speed * 1.2 * 30 * 3_600_000) / STACKACRES_HOUR_MS + 0.5);
          expect([[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => openAt(pose.area, pose.x + dx, pose.y + dy)), when).toBe(true);
          previous = pose;
        }
      }
    });

    it("has the whole town in the middle of the square halfway through, nobody standing inside anybody", () => {
      const fused = new Set<string>();
      const absent: string[] = [];
      const halfway = (gathering.from + gathering.to) / 2;
      for (let hour = halfway; hour < gathering.to - 0.25; hour += 0.25) {
        const there = people.map((name) => ({ name, ...poseAt(plans.get(name)!, hour) }));
        if (hour === halfway) for (const pose of there) if (pose.area !== "city" || pose.x < 640 || pose.x > 1130 || pose.y < 500 || pose.y > 840) absent.push(`${pose.name} in ${pose.area} at ${Math.round(pose.x)},${Math.round(pose.y)}`);
        const standing = there.filter((pose) => pose.doing !== "walk");
        standing.forEach((a, i) => {
          for (const b of standing.slice(i + 1)) if (a.area === b.area && Math.hypot(a.x - b.x, a.y - b.y) < 12) fused.add(`${a.name} and ${b.name}`);
        });
      }
      expect(absent).toEqual([]);
      expect([...fused]).toEqual([]);
    });

    it("sends everyone home to the bed they always sleep in", () => {
      const last = (steps: readonly { hour: number; station: string }[]) => [...steps].sort((a, b) => a.hour - b.hour).at(-1)!.station;
      for (const name of people) expect(last(stepsFor(NPC_ROUTINES[name], gathering.day)), name).toBe(last(NPC_ROUTINES[name].steps));
    });
  });

  it("moves nobody on an ordinary day for the sake of a gathering", () => {
    const plain = ownStations(
      Object.fromEntries(Object.entries(NPC_ROUTINES).map(([name, routine]) => [name, { ...routine, gatherings: undefined }])),
      Object.fromEntries(Object.entries(NPC_STATIONS).filter(([, station]) => !station.on)),
      areas,
    );
    for (const [name, mine] of plain) {
      for (const [key, station] of Object.entries(mine)) expect(OWN.get(name)![key].spots, `${name} at ${key}`).toEqual(station.spots);
    }
    // And no gathering borrows the name of a place somebody already goes: Sam fishes at "sam-river".
    for (const [key, station] of Object.entries(NPC_STATIONS)) expect(Boolean(station.on), key).toBe(key.includes("-gathering-"));
  });

  it("has people carry things on the walks where they are taking something somewhere", () => {
    const carried = new Map<string, Set<string>>();
    for (const [name, routine] of Object.entries(NPC_ROUTINES)) for (const step of routine.steps) if (step.carry) carried.set(name, new Set([...(carried.get(name) ?? []), step.carry]));
    expect(Object.fromEntries([...carried].map(([name, kinds]) => [name, [...kinds].sort()]))).toEqual({
      felix: ["bucket", "crate"],
      jonah: ["bucket"],
      luis: ["crate"],
      maya: ["crate"],
      pablo: ["crate"],
      uma: ["watering-can"],
      winnie: ["flower-bucket"],
    });
    for (const kinds of carried.values()) for (const kind of kinds) expect(YARD_DECOR[kind as keyof typeof YARD_DECOR], kind).toBeDefined();

    // Luis takes a crate from the beds to the Market at noon: in his hands on the way, and set down once he is there.
    const plan = planDay(NPC_ROUTINES.luis, OWN.get("luis")!, areas, STACKACRES_HOUR_MS);
    const poses = Array.from({ length: 600 }, (_, i) => poseAt(plan, 9 + i / 100));
    const walkingWithIt = poses.filter((pose) => pose.carrying === "crate");
    expect(walkingWithIt.length).toBeGreaterThan(3);
    expect(walkingWithIt.every((pose) => pose.doing === "walk")).toBe(true);
    expect(poseAt(plan, 13.5).carrying).toBeUndefined();
    expect(poseAt(plan, 10).carrying).toBeUndefined();
  });

  it("walks Jonah up to the farm of a morning once his story is told, and back to the quay", () => {
    const routine = NPC_ROUTINES.jonah;
    const plan = planDay(routine, OWN.get("jonah")!, areas, STACKACRES_HOUR_MS, undefined, 2, false, undefined, routine.settled!.chapter);
    let previous = poseAt(plan, 0);
    const where = new Map<number, string>();
    for (let s = 0; s < 24 * 3600; s += 20) {
      const hour = s / 3600;
      const pose = poseAt(plan, hour);
      if (pose.area === previous.area) expect(Math.hypot(pose.x - previous.x, pose.y - previous.y), `at ${hour.toFixed(3)}h`).toBeLessThanOrEqual((routine.speed * 20 * 3_600_000) / STACKACRES_HOUR_MS + 0.5);
      expect([[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => openAt(pose.area, pose.x + dx, pose.y + dy)), `in ${pose.area} at ${hour.toFixed(3)}h`).toBe(true);
      if (pose.doing !== "walk") where.set(Math.floor(hour), pose.area);
      previous = pose;
    }
    expect(where.get(10)).toBe("homestead");
    expect(where.get(14)).toBe("city");
    expect(stepsFor(routine, 2, false, undefined, 3).some((step) => step.station === "jonah-farm")).toBe(false);
  });

  it("walks everyone whose story has changed their day through the new one, ending where they always sleep", () => {
    const changed = Object.entries(NPC_ROUTINES).filter(([, routine]) => routine.settled);
    expect(changed.map(([name]) => name).sort()).toEqual(["ada", "bruno", "dev", "elsie", "gemma", "ivy", "jonah", "kiko", "luis", "maya", "pablo", "pierre", "quinn", "ray", "rhea", "uma", "vince", "yusuf"]);
    for (const [name, routine] of changed) {
      const plan = planDay(routine, OWN.get(name)!, areas, STACKACRES_HOUR_MS, daySeed(name, 2), 2, false, undefined, routine.settled!.chapter);
      let previous = poseAt(plan, 0);
      for (let s = 0; s < 24 * 3600; s += 20) {
        const pose = poseAt(plan, s / 3600);
        const when = `${name} in ${pose.area} at ${(s / 3600).toFixed(3)}h`;
        if (pose.area === previous.area) expect(Math.hypot(pose.x - previous.x, pose.y - previous.y), when).toBeLessThanOrEqual((routine.speed * 1.2 * 20 * 3_600_000) / STACKACRES_HOUR_MS + 0.5);
        expect([[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => openAt(pose.area, pose.x + dx, pose.y + dy)), when).toBe(true);
        previous = pose;
      }
      const last = (steps: readonly { hour: number; station: string }[]) => [...steps].sort((x, y) => x.hour - y.hour).at(-1)!.station;
      expect(last(stepsFor(routine, 2, false, undefined, 4)), name).toBe(last(routine.steps));
    }
    // Pablo carries on more of his round than he did.
    const carries = (steps: readonly { carry?: string }[]) => steps.filter((step) => step.carry).length;
    expect(carries(NPC_ROUTINES.pablo.settled!.steps)).toBeGreaterThan(carries(NPC_ROUTINES.pablo.steps));
  });

  it("ends every weekday variant at the station the everyday routine ends at", () => {
    const last = (steps: readonly { hour: number; station: string }[]) => [...steps].sort((a, b) => a.hour - b.hour).at(-1)!.station;
    for (const [name, routine] of Object.entries(NPC_ROUTINES)) {
      for (const steps of Object.values(routine.weekly ?? {})) expect(last(steps!), name).toBe(last(routine.steps));
    }
  });

  it("is the same day on every device, and not the same as yesterday", () => {
    const at = (day: number) => {
      const plan = planDay(NPC_ROUTINES.ray, OWN.get("ray")!, areas, 3_600_000, daySeed("ray", day));
      return [7.5, 8, 8.5, 11, 12.4, 16.2].map((hour) => poseAt(plan, hour));
    };
    expect(at(4)).toEqual(at(4));
    expect(at(4)).not.toEqual(at(5));
  });

  // Squarely below a door is what kept the farmer out of the Market. Beside one, as Ray stands by his, does not.
  it("stands nobody squarely below a door, where they would keep the farmer out", () => {
    const blocking: string[] = [];
    for (const name of Object.keys(NPC_ROUTINES)) {
      for (const [station, { area, spots }] of Object.entries(OWN.get(name)!)) {
        for (const exit of areas[area].exits ?? []) {
          for (const spot of spots) {
            if (spot.indoors) continue;
            const across = spot.x >= exit.x && spot.x <= exit.x + exit.w;
            if (across && spot.y > exit.y && spot.y < exit.y + exit.h + 32) blocking.push(`${station} at ${spot.x},${spot.y}, below the door to ${exit.to}`);
          }
        }
      }
    }
    expect(blocking).toEqual([]);
  });

  it.each([
    ["on a new farm", undefined, 0],
    ["with every repair done", FULL_REVIVAL, 0],
    ["with every repair done and every story told", FULL_REVIVAL, 4],
    ["with every story told and nothing repaired", undefined, 4],
  ] as const)("never stands two people inside one another %s", (_, revival, chapters) => {
    const people = Object.keys(NPC_ROUTINES);
    const fused = new Set<string>();
    for (let day = 1; day <= 7; day++) {
      const plans = people.map((name) => planDay(NPC_ROUTINES[name], OWN.get(name)!, areas, STACKACRES_HOUR_MS, daySeed(name, day), day, false, revival, chapters));
      for (let hour = 0; hour < 24; hour += 0.25) {
        const standing = plans.map((plan, i) => ({ name: people[i], ...poseAt(plan, hour) })).filter((pose) => pose.doing !== "walk" && !pose.indoors);
        standing.forEach((a, i) => {
          for (const b of standing.slice(i + 1)) if (a.area === b.area && Math.hypot(a.x - b.x, a.y - b.y) < 12) fused.add(`${a.name} and ${b.name} at ${Math.round(a.x)},${Math.round(a.y)} in ${a.area}`);
        });
      }
    }
    expect([...fused]).toEqual([]);
  });
});
