import { describe, expect, it } from "vitest";
import { intentOf } from "./farm-actions";
import { queuedSwingIntent, queuedSwingTarget } from "./swing-queue";

describe("queuedSwingTarget", () => {
  it("queues swings at one tree, boulder or obstacle under that target", () => {
    expect(queuedSwingTarget({ action: "chop-tree", nodeId: "t1" })).toBe(intentOf({ action: "chop-tree", nodeId: "t1" }));
    expect(queuedSwingTarget({ action: "mine-stone", nodeId: "stone:mine-1" })).toBe("mine-stone:stone:mine-1");
    expect(queuedSwingTarget({ action: "work-land", obstacleId: "o1" })).toBe("work-land:o1");
  });

  it("keeps two targets in two queues", () => {
    expect(queuedSwingTarget({ action: "chop-tree", nodeId: "t1" })).not.toBe(queuedSwingTarget({ action: "chop-tree", nodeId: "t2" }));
  });

  it("leaves every other action to the duplicate rule", () => {
    expect(queuedSwingTarget({ action: "place-soil-tile", tx: 1, ty: 2 })).toBeNull();
    expect(queuedSwingTarget({ action: "gather-forage", nodeId: "bush-1" })).toBeNull();
  });

  it("names each swing in a queue apart", () => {
    const target = "chop-tree:t1";
    expect(queuedSwingIntent(target, 1)).not.toBe(queuedSwingIntent(target, 2));
    expect(queuedSwingIntent(target, 1).startsWith(target)).toBe(true);
  });
});
