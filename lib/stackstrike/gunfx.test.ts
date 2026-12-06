import { describe, expect, it } from "vitest";
import { WEAPONS } from "./content";
import { BEAM_TRAIL, beamReach, NO_BRASS_GUNS } from "./gunfx";

describe("the guns that are not firearms", () => {
  it("are the laser, Mr. Freeze and the Flamethrower, and are all real special guns", () => {
    expect([...NO_BRASS_GUNS].sort()).toEqual(["flamethrower", "laserbeamer", "mrfreeze"]);
    for (const id of NO_BRASS_GUNS) expect(WEAPONS[id]?.special, id).toBe(true);
  });

  it("leave the firearms alone", () => {
    for (const id of ["pistol", "smg", "shotgun", "boomstick", "m4"]) expect(NO_BRASS_GUNS.has(id), id).toBe(false);
  });
});

describe("a beam", () => {
  it("is only as long as the way it has come, so it starts at the muzzle and never behind the gun", () => {
    expect(beamReach(0)).toBe(0);
    expect(beamReach(40)).toBe(40);
    expect(beamReach(-5)).toBe(0);
  });

  it("stops growing at its full length", () => {
    expect(beamReach(BEAM_TRAIL)).toBe(BEAM_TRAIL);
    expect(beamReach(5000)).toBe(BEAM_TRAIL);
  });
});
