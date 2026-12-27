import { describe, expect, it } from "vitest";
import {
  heldStackAcresCutter,
  ownedStackAcresCutters,
} from "./cutters";

describe("ownedStackAcresCutters", () => {
  it("always includes the Scythe, first", () => {
    expect(ownedStackAcresCutters([])).toEqual(["scythe"]);
    expect(ownedStackAcresCutters(["mower"])).toEqual(["scythe", "mower"]);
  });

  it("drops junk and repeats rather than throwing", () => {
    expect(ownedStackAcresCutters(["mower", "mower", "scythe", "combine", null, 3])).toEqual([
      "scythe",
      "mower",
    ]);
  });
});

describe("heldStackAcresCutter", () => {
  it("falls back to the best one owned when the pick is missing or not owned", () => {
    expect(heldStackAcresCutter(null, ["scythe", "mower"])).toBe("mower");
    expect(heldStackAcresCutter("mower", ["scythe"])).toBe("scythe");
    expect(heldStackAcresCutter("golden-spade", ["scythe"])).toBe("scythe");
    expect(heldStackAcresCutter(undefined, [])).toBe("scythe");
  });
});

