import { readFileSync } from "node:fs";
import { expect, it, vi } from "vitest";
import type { AreaSpecForRoutines } from "./npc-routine";
import { NPC_STATIONS } from "./npc-schedules";
import { NpcWalkers } from "@/components/arcade/stackacres-td/npc-walkers";

vi.mock("phaser4", () => ({ default: {} }));

it("spreads schedule changes over frames and reuses each refreshed plan", () => {
  const areas = new Set([...Object.values(NPC_STATIONS).map(s => s.area), "roadside", "homestead"]);
  const specs = new Map(Array.from(areas, area => [
    area, JSON.parse(readFileSync(`public/stackacres-td/areas/${area}/area.json`, "utf8")) as AreaSpecForRoutines,
  ] as const));
  const walkers = new NpcWalkers(specs, { up: "", down: "", left: "", right: "" });
  const frame = () => walkers.update(1000, 16, 0, 12, "homestead", { x: 0, y: 0, walking: false },
    new Map(), true, null, () => {}, () => {});
  let time = 0;
  // Make one plan consume the frame's allowance independently of machine speed.
  const now = vi.spyOn(performance, "now").mockImplementation(() => time += 5);
  try {
    const pose = (name: string) => walkers.pose(name, 0, 10.5, true);
    const before = pose("ray");
    pose("ivy");
    walkers.setPinnedClock(3_600_000);
    frame();
    expect(walkers.planningBudgetSpent).toBe(false);
    pose("ivy");
    expect(walkers.planningBudgetSpent).toBe(true);
    expect(pose("ray")).toEqual(before);
    frame();
    const refreshed = pose("ray");
    expect(walkers.planningBudgetSpent).toBe(true);
    expect(refreshed).not.toEqual(before);
    frame();
    expect(pose("ray")).toEqual(refreshed);
    expect(walkers.planningBudgetSpent).toBe(false);
  } finally {
    now.mockRestore();
  }
});
