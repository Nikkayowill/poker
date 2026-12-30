import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  afterTalk,
  FRESH_MEMORY,
  joinTalkRecords,
  lineKey,
  parseTalkRecord,
  readTalkRecord,
  recall,
  remember,
  talkChanges,
  type TalkMemory,
  type TalkRecord,
  writeTalkRecord,
} from "./memory";
import { PEOPLE } from "./people";

const memory = (talks: number, lastDay: number | null, ...lines: string[]): TalkMemory => ({ talks, lastDay, seen: lines.map(lineKey) });
const keys = (...lines: string[]) => lines.map(lineKey);

beforeEach(() => {
  const values = new Map<string, string>();
  vi.stubGlobal("window", {
    localStorage: { getItem: (key: string) => values.get(key) ?? null, setItem: (key: string, value: string) => values.set(key, value) },
  });
});
afterEach(() => vi.unstubAllGlobals());

describe("the key of a line", () => {
  it("is short, is its own key, and is the same for a page of the book on any day", () => {
    const key = lineKey("Morning. You're up early.");
    expect(key).toMatch(/^[0-9a-z]{7}$/);
    expect(lineKey(key)).toBe(key);
    expect(lineKey("The gym was fully restored. I wrote that down 3 days ago.")).toBe(lineKey("The gym was fully restored. I wrote that down yesterday."));
  });

  it("is different for every line in town", () => {
    const lines = new Set(JSON.stringify(PEOPLE).match(/"(?:[^"\\]|\\.)*"/g));
    expect(lines.size).toBeGreaterThan(1000);
    expect(new Set([...lines].map(lineKey)).size).toBe(lines.size);
  });
});

describe("joining what two devices remember", () => {
  const phone: TalkRecord = { ray: memory(12, 40, "a", "b"), ivy: memory(2, 9, "x") };
  const computer: TalkRecord = { ray: memory(5, 44, "b", "c"), hank: memory(1, 44, "y") };

  it("loses nothing from either, whichever comes first", () => {
    const joined = joinTalkRecords(phone, computer);
    expect(joined).toEqual({ ray: { talks: 12, lastDay: 44, seen: keys("a", "b", "c") }, ivy: phone.ivy, hank: computer.hank });
    expect(joinTalkRecords(computer, phone)).toEqual(joined);
  });

  it("settles: joining the answer again changes nothing", () => {
    const joined = joinTalkRecords(phone, computer);
    expect(talkChanges(joinTalkRecords(joined, computer), joined)).toEqual({});
    expect(talkChanges(joinTalkRecords(joined, phone), joined)).toEqual({});
  });

  it("keeps the line just heard when both are full", () => {
    const full = (letter: string) => memory(3, 50, ...Array.from({ length: 40 }, (_, i) => `${letter}${i}`));
    const { seen } = joinTalkRecords({ ray: full("kept") }, { ray: full("said") }).ray;
    expect(seen).toHaveLength(40);
    expect(seen.at(-1)).toBe(lineKey("said39"));
  });

  it("sends only the people who changed", () => {
    expect(Object.keys(talkChanges({ ...phone, ray: afterTalk(phone.ray, ["new"], 41) }, phone))).toEqual(["ray"]);
  });
});

describe("a record read back", () => {
  it("turns the words older devices kept into keys", () => {
    expect(parseTalkRecord({ ray: { talks: 3, lastDay: 4, seen: ["Morning to you."] } })).toEqual({ ray: memory(3, 4, "Morning to you.") });
  });

  it("leaves out what doesn't fit and keeps the rest", () => {
    const good = memory(1, 2, "a");
    const bad = { "Not A Name": good, ivy: { ...good, talks: -1 }, hank: { ...good, seen: [7] }, uma: { ...good, lastDay: "today" }, vince: null };
    expect(parseTalkRecord({ ...bad, ray: good })).toEqual({ ray: good });
    for (const value of [null, [], "text", 4]) expect(parseTalkRecord(value)).toBeNull();
  });

  it("knows everyone in town by a name it accepts", () => {
    const everyone = Object.fromEntries(Object.keys(PEOPLE).map((name) => [name, memory(1, 1)]));
    expect(parseTalkRecord(everyone)).toEqual(everyone);
  });
});

describe("remembering on this device", () => {
  it("keeps what the farm's own copy brought while they were still talking", () => {
    const talking = recall("1:a", "ray", 60);
    expect(talking).toEqual(FRESH_MEMORY);
    writeTalkRecord("1:a", { ray: memory(12, 58, "old") });
    remember("1:a", "ray", afterTalk(talking, ["new"], 60));
    expect(readTalkRecord("1:a").ray).toEqual({ talks: 12, lastDay: 60, seen: keys("old", "new") });
  });
});
