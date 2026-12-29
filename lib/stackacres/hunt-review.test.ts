import { describe, expect, it } from "vitest";
import { readHuntBook, recordHunt, reviewArrow } from "./hunt-review";
import {
  AIM_WINDOW_MS, driftFor, dropAt, flightMsFor, heartFor, quarryAt, quarryBeats, rangeFor,
  resolveArrows, swayAt, type ShotParams,
} from "./hunt-shot";
import type { ShotOutcome } from "./hunt-types";
import { QUARRY_SPECIES } from "./hunting";

const hunt: ShotParams = { species: "deer", weapon: "bow", seed: 23, stalk: 70, level: 2, assist: false };
const first = { x: -200, y: 185, pressMs: 1_000, releaseMs: 1_800 };

describe("shot review", () => {
  it.each(QUARRY_SPECIES)("shows the actual impact of the second shot on a startled %s", (species) => {
    const params = { ...hunt, species };
    const flight = flightMsFor(params);
    const releaseMs = first.releaseMs + 2_400;
    const mark = heartFor(params);
    const at = quarryAt(params, quarryBeats(params), releaseMs + flight, first.releaseMs + flight);
    const sway = swayAt(params, releaseMs, 800);
    const second = {
      pressMs: releaseMs - 800, releaseMs,
      x: at.x + mark.x * at.facing - driftFor(params, releaseMs) - sway.x,
      y: mark.y + dropAt(params.weapon, rangeFor(params)) - sway.y,
    };
    const arrows = [first, second];
    const recorded = resolveArrows(params, arrows);
    const review = reviewArrow({ params, arrows }, 1);
    expect(reviewArrow({ params, arrows }, 0).impact.zone).toBe("miss");
    expect(review.impact.zone).toBe("prime");
    expect(review.impact.spot).toEqual(recorded.spot);
    expect(review.to.frame).toEqual(recorded.spot?.frame);
    expect(review.to.facing).toBe(at.facing);
    expect(review.at(0)).toEqual(review.from);
    expect(review.at(flight)).toEqual(review.to);
    expect(review.aim.x).toBeCloseTo(second.x + sway.x);
    expect(review.aim.y).toBeCloseTo(second.y + sway.y);
    expect(review.tip).toBe("");
  });

  it("does not suggest an aim correction after the animal has left", () => {
    const arrow = { ...first, releaseMs: AIM_WINDOW_MS };
    const review = reviewArrow({ params: hunt, arrows: [arrow] }, 0);
    expect(review.impact.miss).toBe("late");
    expect(review.tip).toContain("leaving");
    expect(review.to.act).toBe("gone");
  });

  it("keeps a wary opening after a noisy approach, with time to wait for a stop", () => {
    for (const species of QUARRY_SPECIES) {
      const params = { ...hunt, species, stalk: 25 };
      const beats = quarryBeats(params);
      expect(beats.slice(0, 3).map(b => b.act)).toEqual(["look", "walk", "graze"]);
      expect(quarryAt(params, beats, 0, null).head).toBe(1);
      expect(quarryBeats({ ...params, stalk: 90 })[0].act).toBe("graze");
    }
  });
});

describe("field journal", () => {
  const shot: ShotOutcome = {
    species: "fox", zone: "clean", stalk: 80, shot: 90, xp: 10,
    harvest: { item: "meat", quantity: 0, pelts: 1 },
  };
  it("keeps the best combined score, counts pelts and ignores duplicates", () => {
    const first = recordHunt({}, shot, "rifle");
    expect(first.fox).toEqual({ score: 86, weapon: "rifle", prime: false });
    expect(recordHunt(first, shot, "rifle")).toBe(first);
    expect(recordHunt(first, { ...shot, shot: 60 }, "bow")).toBe(first);
    const better = recordHunt(first, { ...shot, shot: 100, zone: "prime" }, "bow");
    expect(better.fox).toEqual({ score: 92, weapon: "bow", prime: true });
    expect(readHuntBook(JSON.stringify(better))).toEqual(better);
  });

  it("requires a harvest and never awards a record for a foul or miss", () => {
    for (const change of [{ harvest: undefined }, { foul: "young" }, { zone: "bad" }, { zone: "miss" }] as const) {
      expect(recordHunt({}, { ...shot, ...change }, "bow")).toEqual({});
    }
  });

  it("drops unknown and corrupt records without losing other animals", () => {
    expect(readHuntBook("oops")).toEqual({});
    expect(readHuntBook(null)).toEqual({});
    const valid = { weapon: "bow", score: 84, prime: false };
    expect(readHuntBook(JSON.stringify({ deer: valid, whale: valid, fox: { ...valid, score: 105 }, bear: {} }))).toEqual({ deer: valid });
  });
});
