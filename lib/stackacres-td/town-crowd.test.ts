/** The whole town, stepped frame by frame through its busiest hours, watched for people standing in one another. */

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { mulberry32 } from "@/lib/seeded-random";
import { STACKACRES_HOUR_MS } from "@/lib/stackacres/clock";
import { preparePaths, tileKey, type Point } from "./movement";
import { Mind, pickChat } from "./npc-mind";
import { areaMapOf, daySeed, ownStations, planDay, poseOn, type AreaMap, type DayPlan } from "./npc-routine";
import { NPC_ROUTINES, NPC_STATIONS, NPC_TEMPERAMENTS } from "./npc-schedules";
import { GATHERINGS } from "@/lib/stackacres/gatherings";

const FRAME_MS = 33;
const areas: Record<string, AreaMap> = Object.fromEntries(
  ["city", "homestead", "roadside"].map((name) => [name, areaMapOf(JSON.parse(readFileSync(join(process.cwd(), "public/stackacres-td/areas", name, "area.json"), "utf8")))]),
);
areas.city.route = preparePaths(areas.city.grid);
const stations = ownStations(NPC_ROUTINES, NPC_STATIONS, areas);

function openGround(p: Point): boolean {
  const { tile, blocked } = areas.city.grid;
  return !blocked.has(tileKey(Math.floor(p.x / tile), Math.floor(p.y / tile)));
}

function watchTown(day: number, from: number, to: number) {
  const plans = new Map<string, DayPlan>();
  const plan = (name: string, on: number) => {
    const key = `${name}:${on}`;
    if (!plans.has(key)) plans.set(key, planDay(NPC_ROUTINES[name], stations.get(name)!, areas, STACKACRES_HOUR_MS, daySeed(name, on), on));
    return plans.get(key)!;
  };
  const names = Object.keys(NPC_ROUTINES);
  const minds = new Map(names.map((name) => [name, new Mind(NPC_TEMPERAMENTS[name], mulberry32(daySeed(`${name}:mind`, day)))]));
  const where = new Map<string, Point>();
  const talked = new Map<string, number>();
  const random = mulberry32(5);
  const seen = { overlapMs: 0, leap: 0, behindMs: 0, chats: 0, mostInTown: 0, spins: 0 };
  const turned = new Map<string, { facing: string; at: number }>();
  let nextChat = 0;
  for (let now = from * STACKACRES_HOUR_MS; now < to * STACKACRES_HOUR_MS; now += FRAME_MS) {
    const hours = day * 24 + now / STACKACRES_HOUR_MS;
    const shown: { name: string; x: number; y: number; mind: Mind }[] = [];
    for (const name of names) {
      const mind = minds.get(name)!;
      const scheduled = (lag: number) => poseOn((on) => plan(name, on), hours - lag / STACKACRES_HOUR_MS);
      const pose = scheduled(mind.behind());
      const was = where.get(name);
      if (pose.area !== "city" || pose.indoors) {
        mind.reset();
        where.delete(name);
        continue;
      }
      const others = [...where].flatMap(([other, p]) => (other !== name && Math.hypot(p.x - pose.x, p.y - pose.y) < 192 ? [{ name: other, ...p }] : []));
      const look = mind.step({ now, dt: FRAME_MS, night: false, scheduled, farmer: null, talking: false, others, open: openGround });
      if (look.area !== "city") {
        mind.reset();
        where.delete(name);
        continue;
      }
      if (was) seen.leap = Math.max(seen.leap, Math.hypot(look.x - was.x, look.y - was.y));
      seen.behindMs = Math.max(seen.behindMs, mind.behind());
      where.set(name, { x: look.x, y: look.y });
      const before = turned.get(name);
      if (before?.facing !== look.facing) {
        if (before && look.anim === "walk" && now - before.at < 200) seen.spins += 1;
        turned.set(name, { facing: look.facing, at: now });
      }
      shown.push({ name, x: look.x, y: look.y, mind });
    }
    seen.mostInTown = Math.max(seen.mostInTown, shown.length);
    for (let i = 0; i < shown.length; i++) {
      for (let j = i + 1; j < shown.length; j++) {
        // Where the one in front hides most of the one behind.
        if (Math.hypot((shown[i].x - shown[j].x) / 14, (shown[i].y - shown[j].y) / 12) < 0.85) seen.overlapMs += FRAME_MS;
      }
    }
    if (now < nextChat) continue;
    nextChat = now + 1000;
    const pair = pickChat(shown, now, talked, random, openGround);
    if (!pair) continue;
    seen.chats += 1;
    minds.get(pair.a)!.startChat(pair.b, 6000, now, pair.meetA);
    minds.get(pair.b)!.startChat(pair.a, 6000, now, pair.meetB);
  }
  return seen;
}

describe("a crowded town", () => {
  it("keeps people out of one another, still chatting and never far behind their day", () => {
    const seen = watchTown(6, 11.5, 14.5);
    expect(seen.mostInTown).toBeGreaterThan(20);
    expect(seen.chats).toBeGreaterThan(5);
    expect(seen.overlapMs).toBeLessThan(8000);
    expect(seen.leap).toBeLessThan(6);
    expect(seen.behindMs).toBeLessThan(25_000);
  }, 60_000);

  // On this day Elsie was once boxed in by Priya and Felix, and faced left and right by turns on every frame.
  it("never leaves someone in a squeeze spinning on the spot", () => {
    expect(watchTown(0, 8, 11).spins).toBeLessThan(5);
  }, 60_000);

  it.each(GATHERINGS.map((gathering) => [gathering.id, gathering] as const))("gets the whole town through the %s gathering without a pile-up", (_, gathering) => {
    const seen = watchTown(gathering.day, gathering.from + 0.5, gathering.from + 2.5);
    expect(seen.mostInTown).toBeGreaterThanOrEqual(30);
    expect(seen.spins).toBeLessThan(10);
    expect(seen.overlapMs).toBeLessThan(20_000);
    expect(seen.chats).toBeGreaterThan(10);
  });
});
