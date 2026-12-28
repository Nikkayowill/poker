import { expect, it } from "vitest";
import { INSTITUTION_IDS } from "./institutions";
import { repairGives } from "./revival-gives";

it("says what every repair gives", () => {
  for (const id of INSTITUTION_IDS) for (const stage of [1, 2, 3]) expect(repairGives(id, stage).length, `${id} ${stage}`).toBeGreaterThan(0);
  expect(repairGives("shelter", 1)).toEqual(["City homes you can buy as affordable housing", "Repairs can start at the Community Gym"]);
  expect(repairGives("grocery", 1)).toContain("Repairs can start at the Fire & Police");
  expect(repairGives("gym", 2)).toContain("The Treadmill to train on");
});
