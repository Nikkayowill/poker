import { describe, expect, it } from "vitest";
import { FRIENDSHIP_NPCS } from "./friendship";
import { PEOPLE } from "./talk/people";
import { visitorOn, VISITORS } from "./visitors";

describe("who walks out to the farm", () => {
  const friends = ["luis", "ada", "vince"];
  const days = Array.from({ length: 700 }, (_, day) => day);

  it("is nobody until the farmer has a friend in town", () => {
    expect(days.map((day) => visitorOn(day, [])).filter(Boolean)).toEqual([]);
  });

  it("is only ever a friend, on about one ordinary day in three, the same whoever asks", () => {
    const came = days.map((day) => visitorOn(day, friends));
    expect(came.every((who) => who === null || friends.includes(who))).toBe(true);
    expect(came).toEqual(days.map((day) => visitorOn(day + 0.7, [...friends].reverse())));
    const share = came.filter(Boolean).length / days.length;
    expect(share).toBeGreaterThan(0.17);
    expect(share).toBeLessThan(0.31);
    expect(new Set(came.filter(Boolean)).size).toBe(3);
  });

  it("is nobody on church day or market day", () => {
    expect(days.filter((day) => day % 7 === 0 || day % 7 === 6).map((day) => visitorOn(day, friends)).filter(Boolean)).toEqual([]);
  });

  it("covers everyone who takes gifts and lives in town, each with something to say out there", () => {
    expect([...VISITORS].sort()).toEqual(FRIENDSHIP_NPCS.filter((npc) => !["ray", "ivy", "pierre"].includes(npc)).sort());
    for (const name of VISITORS) {
      expect(PEOPLE[name].visit?.call, name).toMatch(/gate/);
      expect(PEOPLE[name].visit?.hello.some((line) => typeof line === "string"), name).toBe(true);
    }
  });
});
