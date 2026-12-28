import { readFileSync } from "node:fs";
import { expect, it } from "vitest";

it("cleans the map up on DESTROY: closing a Phaser game never sends its scenes SHUTDOWN", () => {
  const scene = readFileSync("components/arcade/stackacres-td/scene.ts", "utf8");
  expect(scene).not.toContain("Events.SHUTDOWN");
  expect(scene).toMatch(/Events\.DESTROY, \(\) => \{\s+this\.host\.removeEventListener\("pointerdown"/);
});
