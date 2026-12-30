import { describe, expect, it } from "vitest";
import { calendar, seasons } from "./regional";
import { daysUntil, gatheringNotice, gatheringNow, gatheringOnDay, GATHERINGS } from "./gatherings";
import { PEOPLE } from "./talk/people";
import { NPC_ROUTINES } from "@/lib/stackacres-td/npc-schedules";

describe("the town's gatherings", () => {
  it("fall on the last day of each season, always a market day, once a farm year each", () => {
    expect(GATHERINGS.map((gathering) => [gathering.id, seasons[calendar(gathering.day).season], calendar(gathering.day).date, gathering.day % 7])).toEqual([
      ["planting", "Spring", 14, 6],
      ["river", "Summer", 14, 6],
      ["harvest", "Autumn", 14, 6],
      ["longnight", "Winter", 14, 6],
    ]);
    const year = Array.from({ length: 112 }, (_, day) => gatheringOnDay(day)?.id ?? null);
    expect(year.filter(Boolean)).toHaveLength(8);
    expect([year[41], year[97], year[40]]).toEqual(["harvest", "harvest", null]);
  });

  it("count down to the next one", () => {
    const harvest = GATHERINGS.find((gathering) => gathering.id === "harvest")!;
    expect([40, 41, 42].map((day) => daysUntil(harvest, day))).toEqual([1, 0, 55]);
  });

  it("are on for their own hours, unless it rains", () => {
    expect([16.9, 17, 20.9, 21].map((hour) => gatheringNow(41, hour, false)?.id ?? null)).toEqual([null, "harvest", "harvest", null]);
    expect([10.9, 11, 14.9, 15].map((hour) => gatheringNow(27, hour, false)?.id ?? null)).toEqual([null, "river", "river", null]);
    expect(gatheringNow(41, 18, true)).toBeNull();
    expect(gatheringNow(40, 18, false)).toBeNull();
  });

  it("have a word from everyone who lives here, at every one", () => {
    for (const name of Object.keys(NPC_ROUTINES)) for (const { id } of GATHERINGS) expect(PEOPLE[name]?.gatherings?.[id], `${name} at ${id}`).toBeTruthy();
  });

  it("give nobody the same thing to say at two of them", () => {
    for (const name of Object.keys(NPC_ROUTINES)) expect(new Set(Object.values(PEOPLE[name].gatherings ?? {})).size, name).toBe(GATHERINGS.length);
  });

  it("have talk short enough for a speech bubble", () => {
    for (const gathering of GATHERINGS) for (const line of [...gathering.open, ...gathering.reply]) expect(line.length, line).toBeLessThanOrEqual(40);
  });

  it("have a host who lives here to call the farmer in, each a different one", () => {
    for (const { id, welcome } of GATHERINGS) {
      expect(NPC_ROUTINES[welcome.host]?.gatherings?.[id], `${welcome.host} is at ${id}`).toBeDefined();
      expect(PEOPLE[welcome.host], welcome.host).toBeDefined();
      expect(welcome.line).toMatch(/farmer|my friend/i);
    }
    expect(new Set(GATHERINGS.map((gathering) => gathering.welcome.host)).size).toBe(GATHERINGS.length);
  });

  it("has a line for the forecast, whatever the day", () => {
    const clock = (hour: number) => `${hour > 12 ? hour - 12 : hour} ${hour < 12 ? "AM" : "PM"}`;
    const dry = { today: false, tomorrow: false };
    expect(gatheringNotice(41, 9, dry, clock)).toBe("Today: the harvest supper, in the square from 5 PM.");
    expect(gatheringNotice(41, 18, dry, clock)).toBe("On now: the harvest supper, in the square until 9 PM.");
    expect(gatheringNotice(41, 9, { today: true, tomorrow: false }, clock)).toBe("The harvest supper is rained off. It comes round again next year.");
    expect(gatheringNotice(41, 22, dry, clock)).toBe("Next gathering: the Long Night, in 14 days.");
    expect(gatheringNotice(26, 9, dry, clock)).toBe("Tomorrow: river day, in the square from 11 AM.");
    expect(gatheringNotice(26, 9, { today: false, tomorrow: true }, clock)).toBe("Tomorrow: river day, in the square from 11 AM, unless the rain puts it off.");
    expect(gatheringNotice(56 * 40_000 + 3, 9, dry, clock)).toBe("Next gathering: the planting supper, in 10 days.");
  });
});
