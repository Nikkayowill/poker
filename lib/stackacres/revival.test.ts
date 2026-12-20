import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { INSTITUTION_IDS } from "./institutions";
import {
  FRESH_REVIVAL,
  INSTITUTION_OF_TAG,
  REVIVAL_MAX_STAGE,
  REVIVAL_STAGES,
  REVIVAL_STAGE_TEXT,
  nextStage,
  repairBlock,
  repairBlockMessage,
  revivalFromRows,
} from "./revival";

const none = { shelter: 0, grocery: 0 };
const plenty = () => 10_000;

describe("Town Revival stages", () => {
  it("gives every institution REVIVAL_MAX_STAGE stages, each dearer than the last", () => {
    for (const id of INSTITUTION_IDS) {
      expect(REVIVAL_STAGES[id]).toHaveLength(REVIVAL_MAX_STAGE);
      expect(REVIVAL_STAGE_TEXT[id]).toHaveLength(REVIVAL_MAX_STAGE);
      for (let i = 1; i < REVIVAL_MAX_STAGE; i += 1) expect(REVIVAL_STAGES[id][i].cost.gold).toBeGreaterThan(REVIVAL_STAGES[id][i - 1].cost.gold);
    }
  });

  it("never gates a stage on itself, so nothing can lock forever", () => {
    for (const id of INSTITUTION_IDS) {
      for (const stage of REVIVAL_STAGES[id]) if (stage.gate.kind === "stage") expect(stage.gate.of).not.toBe(id);
    }
  });

  it("can restore every institution from a fresh farm by repairing in some order", () => {
    const stages: Record<string, number> = { ...FRESH_REVIVAL };
    const community = { shelter: 1_000, grocery: 1_000 };
    for (let round = 0; round < 20; round += 1) {
      for (const id of INSTITUTION_IDS) {
        if (repairBlock({ institution: id, stages: stages as typeof FRESH_REVIVAL, community, held: plenty, gold: null }) === null) stages[id] += 1;
      }
    }
    for (const id of INSTITUTION_IDS) expect(stages[id], id).toBe(REVIVAL_MAX_STAGE);
  });

  it("names the first thing missing", () => {
    expect(repairBlock({ institution: "shelter", stages: FRESH_REVIVAL, community: none, held: plenty, gold: 99_999 })?.kind).toBe("gate");
    expect(repairBlock({ institution: "shelter", stages: FRESH_REVIVAL, community: { shelter: 8, grocery: 0 }, held: () => 0, gold: 99_999 })?.kind).toBe("material");
    expect(repairBlock({ institution: "shelter", stages: FRESH_REVIVAL, community: { shelter: 8, grocery: 0 }, held: plenty, gold: 10 })?.kind).toBe("gold");
    expect(repairBlock({ institution: "shelter", stages: FRESH_REVIVAL, community: { shelter: 8, grocery: 0 }, held: plenty, gold: null })).toBeNull();
    expect(repairBlock({ institution: "gym", stages: { ...FRESH_REVIVAL, gym: 3 }, community: none, held: plenty, gold: null })?.kind).toBe("done");
    expect(nextStage({ ...FRESH_REVIVAL, gym: 3 }, "gym")).toBeNull();
  });

  it("says what's missing in plain words", () => {
    const block = repairBlock({ institution: "shelter", stages: FRESH_REVIVAL, community: { shelter: 3, grocery: 0 }, held: plenty, gold: null });
    expect(block && repairBlockMessage(block, "shelter")).toBe("The Town Shelter needs 8 deliveries from your Supply Board orders first. So far: 3.");
  });

  it("reads stored rows safely, ignoring anything unknown or out of range", () => {
    expect(revivalFromRows([{ institution: "gym", stage: 2 }, { institution: "bogus", stage: 3 }, { institution: "shelter", stage: 9 }])).toEqual({
      ...FRESH_REVIVAL,
      gym: 2,
      shelter: REVIVAL_MAX_STAGE,
    });
  });

  it("puts the shelter in the chapel and fire/police in both stations", () => {
    expect(INSTITUTION_OF_TAG.chapel).toBe("shelter");
    expect(INSTITUTION_OF_TAG.firestation).toBe("safety");
    expect(INSTITUTION_OF_TAG.policestation).toBe("safety");
  });
});

describe("homestead_revival schema", () => {
  it("allows every institution and stage the game uses", () => {
    const sql = readFileSync(path.join(process.cwd(), "supabase/migrations", readdirSync(path.join(process.cwd(), "supabase/migrations")).filter((name) => name.endsWith("_stackacres_revival.sql")).sort().at(-1) ?? ""), "utf8");
    for (const id of INSTITUTION_IDS) expect(sql).toContain(`'${id}'`);
    expect(sql).toContain(`stage between 0 and ${REVIVAL_MAX_STAGE}`);
  });
});
