import { describe, expect, it, vi } from "vitest";
import area from "@/public/stackacres-td/areas/homestead/area.json";
import { HAND_HOME } from "@/components/arcade/stackacres-td/hand-rig";

vi.mock("phaser", () => ({ default: {} }));

describe("the hand's home spot", () => {
  it("is on open ground, or he can never walk to a bed", () => {
    const square = [Math.floor(HAND_HOME.x / area.tile), Math.floor(HAND_HOME.y / area.tile)].join();
    const solid = [...area.blocked, ...area.props.flatMap((prop) => ("blocks" in prop ? prop.blocks ?? [] : []))];
    expect(solid.map((tile) => tile.join())).not.toContain(square);
  });
});
