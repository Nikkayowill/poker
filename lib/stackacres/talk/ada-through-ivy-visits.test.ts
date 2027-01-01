import { expect, it } from "vitest";
import { PEOPLE } from "./people";

const neighbours = ["ada", "bruno", "cora", "dev", "elsie", "felix", "gemma", "gus", "hank", "hugo", "iris", "ivy"];

it.each(neighbours)("%s has fresh everyday talk as visits add up, even without story progress", (id) => {
  const gates = PEOPLE[id].general.flatMap((line) =>
    typeof line === "string" || line.when ? [] : [line.minTalks],
  );
  expect(gates).toEqual(expect.arrayContaining([2, 4, 7]));
});
