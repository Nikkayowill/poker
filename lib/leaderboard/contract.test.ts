import { expect, it } from "vitest";
import { DUEL_GAMES } from "@/lib/pvp/registry";
import { HEAD_TO_HEAD_GAMES } from "./contract";

it("names every duel lib/pvp offers, or its results would be dropped silently", () => {
  for (const gameId of Object.keys(DUEL_GAMES)) expect(HEAD_TO_HEAD_GAMES.has(gameId), gameId).toBe(true);
});
