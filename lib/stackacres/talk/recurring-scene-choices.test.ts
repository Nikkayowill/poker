import { describe, expect, it } from "vitest";
import { mulberry32 } from "@/lib/seeded-random";
import { FRESH_REVIVAL, NEVER_REPAIRED } from "../revival";
import { Conversation } from "./conversation";
import { UNKNOWN_FARM } from "./farm-known";
import { NOTHING_YET } from "./matter";
import { PEOPLE } from "./people";
import { SCENES } from "./scenes";
import type { TalkContext } from "./types";

const context: TalkContext = {
  hour: 10, day: 30, rainy: false, revival: FRESH_REVIVAL, repaired: NEVER_REPAIRED,
  landlord: false, farm: UNKNOWN_FARM, sold: null, homes: 0, friends: 0, visiting: false,
  fitness: 0, community: { shelter: 0, grocery: 0 }, holding: {},
  owns: { market: false, restaurant: false, bakery: false }, points: 75, giftedToday: false,
  wanted: 0, loved: null, firstGift: null, chapter: 4, stories: {}, talks: 20, lastDay: 29,
  matter: NOTHING_YET, matters: {},
};

describe("friendship scene continuations", () => {
  it.each(["ada", "bruno", "gemma", "jonah", "luis", "ray"] as const)(
    "lets both replies reach %s's last choice before marking the chapter told",
    (npc) => {
      const scene = SCENES[npc]![3];
      for (const choice of ["scene", "scene-second"] as const) {
        const talk = new Conversation(PEOPLE[npc], context, [], mulberry32(1), scene);
        talk.open();
        let turn = talk.ask("scene");
        for (let i = 0; i < 3; i++) {
          expect(turn.told).toBeUndefined();
          expect(turn.replies).toEqual(["scene", "scene-second"]);
          const [first, second] = scene.beats[i].replies!;
          expect(talk.label("scene")).not.toBe(talk.label("scene-second"));
          expect(first.answer).not.toBe(second?.answer);
          const reply = choice === "scene" ? first : second!;
          expect(talk.label(choice)).toBe(reply.label);
          turn = talk.ask(choice);
          expect(turn.line).toBe(`${reply.answer} ${scene.beats[i + 1].say}`);
        }
        expect(turn.told).toBe(true);
        expect(turn.replies).not.toContain("scene");
        expect(turn.replies).toContain("bye");
      }
    },
  );
});
