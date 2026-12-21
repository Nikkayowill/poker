import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { displayName } from "./display-names";
import {
  FRIENDSHIP_LADDER,
  FRIENDSHIP_NPCS,
  GIFTABLE_ITEMS,
  NPC_GIFT_CATALOGUE,
  freshFriendship,
  friendshipView,
  giftPreference,
  rungThresholdsFor,
} from "./friendship";
import { isMachineItem } from "./machine-items";

describe("the personality board's names", () => {
  it("shows the board's names and keeps the stored ids", () => {
    expect(displayName("ivy")).toBe("Beara");
    expect(displayName("kiko")).toBe("Kito");
    expect(displayName("maya")).toBe("Mateo");
    expect(displayName("uma")).toBe("Umar");
    expect(displayName("gemma")).toBe("Gemma");
    expect(FRIENDSHIP_NPCS).toContain("ivy");
    expect(NPC_GIFT_CATALOGUE.ivy.label).toBe("Beara");
  });
});

describe("the personality board's gifts", () => {
  it("gives everyone at least one loved gift, so gifting beats a free hello", () => {
    for (const npc of FRIENDSHIP_NPCS) {
      expect(Object.values(NPC_GIFT_CATALOGUE[npc].preferences), npc).toContain("loved");
    }
  });

  it("only names items the game has, and every one can be given", () => {
    for (const npc of FRIENDSHIP_NPCS) {
      for (const item of Object.keys(NPC_GIFT_CATALOGUE[npc].preferences)) {
        expect(isMachineItem(item), `${npc}: ${item}`).toBe(true);
        expect(GIFTABLE_ITEMS, `${npc}: ${item}`).toContain(item);
      }
    }
  });

  it("follows the board where the game has the item", () => {
    expect(giftPreference("ray", "stew")).toBe("loved");
    expect(giftPreference("ray", "milk")).toBe("loved");
    expect(giftPreference("gemma", "wool_blanket")).toBe("loved");
    expect(giftPreference("luis", "eggplant")).toBe("loved");
    expect(giftPreference("maya", "flour")).toBe("loved");
    expect(giftPreference("ada", "salad")).toBe("liked");
  });
});

describe("keepsake ladders not written yet", () => {
  it("never hands the server a rung that does not exist", () => {
    for (const npc of FRIENDSHIP_NPCS) {
      expect(rungThresholdsFor(npc).length, npc).toBe(FRIENDSHIP_LADDER[npc].length);
    }
    expect(rungThresholdsFor("gemma")).toEqual([]);
    expect(rungThresholdsFor("ivy").length).toBe(4);
  });

  it("says plainly that someone has no keepsakes yet", () => {
    const view = friendshipView("gemma", { ...freshFriendship(), points: 12, claimedRungs: [0] }, new Date("2026-12-20T00:00:00Z"));
    expect(view.hasLadder).toBe(false);
    expect(view.keepsakesHeld).toEqual([]);
    expect(friendshipView("ivy", freshFriendship(), new Date()).hasLadder).toBe(true);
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
