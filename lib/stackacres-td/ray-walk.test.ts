import { expect, it } from "vitest";
import { RayWalk } from "./ray-walk";

it("walks Ray around blocked squares, gives the player room, and stops to talk", () => {
  const walk = new RayWalk();
  const grid = { tile: 16, width: 40, height: 40, blocked: new Set(["20,24", "20,25"]) };
  const farmer = { x: 410, y: 396 };
  for (let t = 0; t < 4500; t += 40) {
    walk.step(grid, farmer, t, 40, false);
    expect(Math.floor(walk.pose.x / 16) === 20 && [24,25].includes(Math.floor(walk.pose.y / 16))).toBe(false);
  }
  const distance = Math.hypot(farmer.x - walk.pose.x, farmer.y - walk.pose.y);
  expect(distance).toBeGreaterThan(30);
  expect(distance).toBeLessThanOrEqual(36);
  const { x, y } = walk.pose;
  walk.step(grid, { x: 210, y: 396 }, 5000, 40, true);
  expect(walk.pose).toMatchObject({ x, y, doing: "idle" });
});

it("finishes the conversation, then walks all the way to the gate", () => {
  const walk = new RayWalk();
  const grid = { tile: 16, width: 40, height: 40, blocked: new Set<string>() };
  const gate = { x: 80, y: 340 };
  walk.step(grid, { x: 460, y: 396 }, 0, 40, false);
  const start = walk.pose;
  expect(walk.walkHome(grid, gate, 40, 40, true)).toBe(false);
  expect(walk.pose).toMatchObject({ x: start.x, y: start.y });
  let arrived = false;
  for (let t = 80; !arrived && t < 5000; t += 40) arrived = walk.walkHome(grid, gate, t, 40, false);
  expect(arrived).toBe(true);
  expect(walk.pose).toMatchObject(gate);
});
