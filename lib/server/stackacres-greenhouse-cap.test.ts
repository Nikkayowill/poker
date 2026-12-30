import { randomUUID } from "node:crypto";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { GREENHOUSE_SLOT_CAP } from "@/lib/stackacres/greenhouse";
import { GreenhouseFullError, createStackAcresUnit, listStackAcresUnits } from "./stackacres-store";

describe("the Greenhouse's beds", () => {
  it("hold when more sows arrive at once than there is room for, as the database holds them", async () => {
    const profileId = randomUUID();
    const sow = () => createStackAcresUnit(profileId, {
      stock: "carrot", stake: 1, yieldQuantity: 1, startedAt: new Date(), readyAt: new Date(), lastFedAt: null, lastWateredAt: null, permanent: false, housedIn: "greenhouse",
    });
    const tried = await Promise.allSettled(Array.from({ length: GREENHOUSE_SLOT_CAP + 4 }, sow));
    expect(await listStackAcresUnits(profileId)).toHaveLength(GREENHOUSE_SLOT_CAP);
    expect(tried.filter((result) => result.status === "rejected").every((result) => (result as PromiseRejectedResult).reason instanceof GreenhouseFullError)).toBe(true);
  });
});
