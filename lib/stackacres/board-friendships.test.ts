import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  FRIENDSHIP_LADDER,
  FRIENDSHIP_NPCS,
  rungThresholdsFor,
} from "./friendship";

describe("keepsake ladders not written yet", () => {
  it("never hands the server a rung that does not exist", () => {
    for (const npc of FRIENDSHIP_NPCS) {
      expect(rungThresholdsFor(npc).length, npc).toBe(FRIENDSHIP_LADDER[npc].length);
    }
    expect(rungThresholdsFor("gemma")).toEqual([]);
    expect(rungThresholdsFor("ivy").length).toBe(4);
  });
});

describe("homestead_friendship npc check", () => {
  it("allows every NPC the game can befriend", () => {
    const dir = path.join(process.cwd(), "supabase/migrations");
    const definition = /add constraint homestead_friendship_npc_check\s+check\s*\(\s*npc\s+in\s*\(([\s\S]*?)\)\s*\)/;
    let allowed: Set<string> | null = null;
    for (const file of readdirSync(dir).filter((name) => name.endsWith(".sql")).sort()) {
      const match = definition.exec(readFileSync(path.join(dir, file), "utf8"));
      if (match) allowed = new Set([...match[1].matchAll(/'([a-z0-9_]+)'/g)].map((m) => m[1]));
    }
    expect(FRIENDSHIP_NPCS.filter((npc) => !allowed?.has(npc))).toEqual([]);
  });
});
