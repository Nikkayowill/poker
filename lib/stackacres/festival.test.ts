import { describe, expect, it } from "vitest";
import { calendar } from "./regional";
import { supperIn, supperOn } from "./festival";
import { PEOPLE } from "./talk/people";
import { NPC_ROUTINES } from "@/lib/stackacres-td/npc-schedules";

describe("the harvest supper", () => {
  it("falls on the last day of autumn, a market day, once a farm year", () => {
    const days = Array.from({ length: 112 }, (_, day) => day).filter((day) => supperIn(day) === 0);
    expect(days).toEqual([41, 97]);
    for (const day of days) {
      expect(calendar(day)).toMatchObject({ name: "Autumn", date: 14 });
      expect(day % 7).toBe(6);
    }
    expect([supperIn(40), supperIn(42)]).toEqual([1, 55]);
  });

  it("is on for the evening, unless it rains", () => {
    expect([16.9, 17, 20.9, 21].map((hour) => supperOn(41, hour, false))).toEqual([false, true, true, false]);
    expect(supperOn(41, 18, true)).toBe(false);
    expect(supperOn(40, 18, false)).toBe(false);
  });

  it("has a word from everyone who lives here", () => {
    for (const name of Object.keys(NPC_ROUTINES)) expect(PEOPLE[name]?.supper, name).toBeTruthy();
  });
});
