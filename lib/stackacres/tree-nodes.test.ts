import { describe, expect, it } from "vitest";
import homesteadArea from "@/public/stackacres-td/areas/homestead/area.json";
import { WOOD_NODE_IDS, treeNodeIdForProp } from "./tree-nodes";

describe("tree catalogue", () => {
  it("never repeats an id", () => {
    expect(new Set(WOOD_NODE_IDS).size).toBe(WOOD_NODE_IDS.length);
  });

  it("keeps the four original ids on the trees that already carry them", () => {
    const tagged = homesteadArea.props.filter((prop) => "tag" in prop && String(prop.tag).startsWith("tree:"));
    expect(tagged).toHaveLength(4);
    for (const prop of tagged) expect(`tree:${treeNodeIdForProp(prop)}`).toBe(prop.tag);
  });
});
