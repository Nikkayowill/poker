import { describe, expect, it } from "vitest";
import { REGROW_MS } from "@/lib/stackacres/stone-nodes";
import { WOOD_RESPAWN_MS } from "@/lib/stackacres/wood";
import { FORAGE_REGROW_MS } from "@/lib/stackacres/forage";
import { spentForage, spentStones, spentTrees } from "./gather-nodes";

const node = <Id extends string>(nodeId: Id, ready: boolean, respawnProgress: number | null) => ({
  nodeId,
  ready,
  hitsRemaining: ready ? 3 : 0,
  respawnProgress,
});

const forage = (nodeId: "homestead-1" | "homestead-2", ready: boolean, respawnProgress: number | null) => ({
  nodeId,
  ready,
  crop: "radish" as const,
  respawnProgress,
});

describe("spentTrees", () => {
  it("lists a tree that is still regrowing, named by its tag", () => {
    const [tree] = spentTrees([node("homestead-3", false, 0.25)], 1000);
    expect(tree.tag).toBe("tree:homestead-3");
    expect(tree.regrowAt).toBe(1000 + WOOD_RESPAWN_MS * 0.75);
  });

  it("gives a tree felled just now the full wait", () => {
    const [tree] = spentTrees([node("homestead-4", false, 0)], 5000);
    expect(tree.regrowAt).toBe(5000 + WOOD_RESPAWN_MS);
  });
});

describe("spentStones", () => {
  it("keeps the stone id as the tag and waits out the longer stone regrow", () => {
    const [rock] = spentStones([node("stone:mine-2" as const, false, 0.5)], 100);
    expect(rock.tag).toBe("stone:mine-2");
    expect(rock.regrowAt).toBe(100 + REGROW_MS * 0.5);
  });
});

describe("spentForage", () => {
  it("makes a picked-over stub of one that is still coming back", () => {
    const [bush] = spentForage([forage("homestead-2", false, 0.25)], 100);
    expect(bush.tag).toBe("forage:homestead-2");
    expect(bush.regrowAt).toBe(100 + FORAGE_REGROW_MS * 0.75);
  });
});

