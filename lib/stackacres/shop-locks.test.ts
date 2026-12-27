import { describe, expect, it } from "vitest";
import { STACKACRES_FEED } from "./catalogue";
import { STACKACRES_TOOL_TIER_DEFS } from "./equipment";
import {
  STACKACRES_MAX_MILESTONE,
  evaluateStackAcresShopLock,
  nextStackAcresMilestone,
  stackacresMilestone,
  stackacresQuestFlags,
  stackacresShopLockRefusal,
  type StackAcresShopProgress,
} from "./shop-locks";

const NEW_FARM: StackAcresShopProgress = {
  sectors: ["farmstead"],
  influence: 0,
  greenhouseBuilt: false,
  cropFieldsUnlocked: false,
};

function farm(patch: Partial<StackAcresShopProgress>): StackAcresShopProgress {
  return { ...NEW_FARM, ...patch };
}

describe("quest flags", () => {
  it("reads land off the DERIVED sector list, not off a clear ledger", () => {
    // The distinction that carries live farms:
    const flags = stackacresQuestFlags(farm({ sectors: ["farmstead", "wallow"] }));
    expect([...flags].sort()).toEqual(["cleared_wallow"]);
  });

  it("reads the Crop Fields off the standalone flag, not the sector list", () => {
    const flags = stackacresQuestFlags(farm({ cropFieldsUnlocked: true }));
    expect([...flags]).toEqual(["crop_fields_unlocked"]);
  });

  it("treats any Town Influence at all as the town's first order", () => {
    expect(stackacresQuestFlags(farm({ influence: 0 })).has("town_trusted")).toBe(false);
    expect(stackacresQuestFlags(farm({ influence: 1 })).has("town_trusted")).toBe(true);
  });
});

describe("the milestone count", () => {
  it("counts in ANY order, not as a leading run", () => {
    // A leading-run count would call this milestone 1 and lock the farm out of its own equipment.
    const landOnly = farm({
      sectors: ["farmstead", "wallow", "oxfields"],
      cropFieldsUnlocked: true,
    });
    expect(stackacresMilestone(landOnly)).toBe(3);
  });

  it("only goes up as facts are added", () => {
    let last = 0;
    const steps: StackAcresShopProgress[] = [
      NEW_FARM,
      farm({ cropFieldsUnlocked: true }),
      farm({ cropFieldsUnlocked: true, influence: 4 }),
      farm({ sectors: ["farmstead", "wallow"], cropFieldsUnlocked: true, influence: 4 }),
      farm({
        sectors: ["farmstead", "wallow"],
        cropFieldsUnlocked: true,
        influence: 4,
        greenhouseBuilt: true,
      }),
      farm({
        sectors: ["farmstead", "wallow", "oxfields"],
        cropFieldsUnlocked: true,
        influence: 4,
        greenhouseBuilt: true,
      }),
    ];
    for (const step of steps) {
      const milestone = stackacresMilestone(step);
      expect(milestone).toBeGreaterThanOrEqual(last);
      last = milestone;
    }
    expect(last).toBe(STACKACRES_MAX_MILESTONE);
  });

  it("points at the first thing still undone, and at nothing on a finished farm", () => {
    expect(nextStackAcresMilestone(NEW_FARM)).toBe("crop_fields_unlocked");
    expect(nextStackAcresMilestone(farm({ cropFieldsUnlocked: true }))).toBe("town_trusted");
    expect(
      nextStackAcresMilestone(
        farm({
          sectors: ["farmstead", "wallow", "oxfields"],
          cropFieldsUnlocked: true,
          influence: 1,
          greenhouseBuilt: true,
        }),
      ),
    ).toBeNull();
  });
});

describe("evaluating a shelf row", () => {
  it("starts a gated row SHUT and only a met condition opens it", () => {
    const row = { requiredQuestFlag: "cleared_wallow" } as const;
    expect(evaluateStackAcresShopLock(row, NEW_FARM).isUnlocked).toBe(false);
    expect(
      evaluateStackAcresShopLock(row, farm({ sectors: ["farmstead", "wallow"] }))
        .isUnlocked,
    ).toBe(true);
  });

  it("says how far along a milestone row is, and what to do next", () => {
    const state = evaluateStackAcresShopLock(
      { minimumMilestone: 3 },
      farm({ cropFieldsUnlocked: true }),
    );
    expect(state.isUnlocked).toBe(false);
    expect(state.milestone).toBe(1);
    expect(state.milestoneRequired).toBe(3);
    expect(state.lockHint).toBe(
      "Requires 3 farm milestones (1 done) — next: Fill an order for the town",
    );
  });

  it("ANDs the two conditions, and answers with the specific one first", () => {
    const row = { requiredQuestFlag: "greenhouse_raised", minimumMilestone: 2 } as const;
    const missingQuest = farm({ sectors: ["farmstead", "wallow"], cropFieldsUnlocked: true });
    expect(evaluateStackAcresShopLock(row, missingQuest).lockHint).toBe(
      "Requires: Raise the Greenhouse",
    );
    const missingMilestone = farm({ greenhouseBuilt: true });
    const state = evaluateStackAcresShopLock(row, missingMilestone);
    expect(state.isUnlocked).toBe(false);
    expect(state.lockHint).toContain("Requires 2 farm milestones");
    expect(
      evaluateStackAcresShopLock(row, farm({ cropFieldsUnlocked: true, greenhouseBuilt: true }))
        .isUnlocked,
    ).toBe(true);
  });

  it("words the server's refusal off the same hint the shelf shows", () => {
    const state = evaluateStackAcresShopLock({ requiredQuestFlag: "cleared_wallow" }, NEW_FARM);
    expect(stackacresShopLockRefusal("Bulk Shipment", state)).toBe(
      "Ray won't sell you a Bulk Shipment yet. Requires: Buy a Sheep Pen.",
    );
  });
});

describe("what Ray's shelf actually asks for", () => {
  it("never asks for more milestones than exist", () => {
    const rows = [...Object.values(STACKACRES_FEED), ...Object.values(STACKACRES_TOOL_TIER_DEFS)];
    for (const row of rows) {
      expect(row.minimumMilestone ?? 0).toBeLessThanOrEqual(STACKACRES_MAX_MILESTONE);
    }
  });

  it("opens the whole shelf to a farm that has cleared its three districts", () => {
    const worked = farm({
      sectors: ["farmstead", "wallow", "oxfields"],
      cropFieldsUnlocked: true,
    });
    for (const row of [
      ...Object.values(STACKACRES_FEED),
      ...Object.values(STACKACRES_TOOL_TIER_DEFS),
    ]) {
      expect(evaluateStackAcresShopLock(row, worked).isUnlocked).toBe(true);
    }
  });
});
