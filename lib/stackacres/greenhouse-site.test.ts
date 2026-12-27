import { describe, expect, it } from "vitest";
import { HOMESTEAD_MAP_HEIGHT, HOMESTEAD_MAP_WIDTH } from "./homestead-ground";
import { isHoeableMapTile, isWildMapTile } from "./hoeable";
import {
  GREENHOUSE_TILES_DEEP,
  GREENHOUSE_TILES_WIDE,
  greenhouseCovers,
  greenhouseDoor,
  greenhouseFront,
  greenhousePlacementProblem,
  greenhouseSiteFromRow,
  greenhouseSiteKey,
  greenhouseSquares,
  nearestGreenhouseSite,
  type GreenhouseGround,
  type GreenhouseSite,
} from "./greenhouse-site";

const EMPTY: GreenhouseGround = { beds: new Set(), fences: new Set(), animals: new Set(), buildings: new Set<string>() };
const sitesWhereItMayStand = (ground: GreenhouseGround = EMPTY): GreenhouseSite[] => {
  const sites: GreenhouseSite[] = [];
  for (let ty = 0; ty < HOMESTEAD_MAP_HEIGHT; ty++) {
    for (let tx = 0; tx < HOMESTEAD_MAP_WIDTH; tx++) if (greenhousePlacementProblem({ tx, ty }, ground) === null) sites.push({ tx, ty });
  }
  return sites;
};

describe("the Greenhouse's plan", () => {
  it("covers a 5 by 4 block with its door square in front of the middle", () => {
    const site = { tx: 10, ty: 6 };
    const squares = greenhouseSquares(site);
    expect(squares).toHaveLength(GREENHOUSE_TILES_WIDE * GREENHOUSE_TILES_DEEP);
    expect(greenhouseDoor(site)).toEqual({ tx: 12, ty: 10 });
    expect(squares.every(({ tx, ty }) => greenhouseCovers(site, tx, ty))).toBe(true);
    expect(greenhouseCovers(site, 15, 6)).toBe(false);
    expect(greenhouseCovers(site, 10, 10)).toBe(false);
    expect(greenhouseCovers(null, 10, 6)).toBe(false);
  });

  it("puts its front corner in the middle of the bottom edge", () => {
    expect(greenhouseFront({ tx: 10, ty: 6 })).toEqual({ x: 200, y: 160 });
  });
});

describe("greenhousePlacementProblem", () => {
  const [open] = sitesWhereItMayStand();

  it("has open yard to put it on", () => {
    expect(sitesWhereItMayStand().length).toBeGreaterThan(4);
  });

  it("allows an open site", () => {
    expect(greenhousePlacementProblem(open, EMPTY)).toBeNull();
  });

  it("refuses off the map and fractional squares", () => {
    expect(greenhousePlacementProblem({ tx: -1, ty: 0 }, EMPTY)).toBe("ground");
    expect(greenhousePlacementProblem({ tx: HOMESTEAD_MAP_WIDTH - 2, ty: 20 }, EMPTY)).toBe("ground");
    expect(greenhousePlacementProblem({ tx: open.tx + 0.5, ty: open.ty }, EMPTY)).toBe("ground");
  });

  it("refuses where any square is not open grass", () => {
    let blocked: GreenhouseSite | null = null;
    for (let ty = 0; ty < HOMESTEAD_MAP_HEIGHT && !blocked; ty++) {
      for (let tx = 0; tx < HOMESTEAD_MAP_WIDTH && !blocked; tx++) if (!isHoeableMapTile(tx, ty)) blocked = { tx, ty };
    }
    expect(greenhousePlacementProblem(blocked!, EMPTY)).toBe("ground");
  });

  it("keeps off the wild land beyond the yard", () => {
    let wild: GreenhouseSite | null = null;
    for (let ty = 0; ty < HOMESTEAD_MAP_HEIGHT && !wild; ty++) {
      for (let tx = 0; tx < HOMESTEAD_MAP_WIDTH && !wild; tx++) if (isWildMapTile(tx, ty)) wild = { tx, ty };
    }
    expect(greenhousePlacementProblem(wild!, EMPTY)).toBe("ground");
    for (const site of sitesWhereItMayStand()) {
      for (const { tx, ty } of greenhouseSquares(site)) expect(isWildMapTile(tx, ty)).toBe(false);
    }
  });

  it("refuses over a bed, a fence or an animal", () => {
    const inside = greenhouseSiteKey(open.tx + 2, open.ty + 1);
    expect(greenhousePlacementProblem(open, { ...EMPTY, beds: new Set([inside]) })).toBe("bed");
    expect(greenhousePlacementProblem(open, { ...EMPTY, fences: new Set([inside]) })).toBe("fence");
    expect(greenhousePlacementProblem(open, { ...EMPTY, animals: new Set([inside]) })).toBe("animal");
  });

  it("refuses with the farmer inside the plan, and not with him beside it", () => {
    expect(greenhousePlacementProblem(open, EMPTY, [{ tx: open.tx + 1, ty: open.ty + 1 }])).toBe("farmer");
    expect(greenhousePlacementProblem(open, EMPTY, [{ tx: open.tx - 1, ty: open.ty }])).toBeNull();
  });

  it("keeps the square in front of the door free of fence", () => {
    const door = greenhouseDoor(open);
    expect(greenhousePlacementProblem(open, { ...EMPTY, fences: new Set([greenhouseSiteKey(door.tx, door.ty)]) })).toBe("door");
  });
});

describe("nearestGreenhouseSite", () => {
  it("answers the wanted spot when it is free", () => {
    const [open] = sitesWhereItMayStand();
    expect(nearestGreenhouseSite(open, EMPTY)).toEqual(open);
  });

  it("moves to the closest free spot when it is not", () => {
    const [open] = sitesWhereItMayStand();
    const ground: GreenhouseGround = { ...EMPTY, fences: new Set([greenhouseSiteKey(open.tx + 1, open.ty + 1)]) };
    const found = nearestGreenhouseSite(open, ground);
    expect(found).not.toBeNull();
    expect(found).not.toEqual(open);
    expect(greenhousePlacementProblem(found!, ground)).toBeNull();
  });
});

describe("greenhouseSiteFromRow", () => {
  it("reads a row's square, as the database or the batch sends it", () => {
    expect(greenhouseSiteFromRow({ tx: 12, ty: "7" })).toEqual({ tx: 12, ty: 7 });
  });

  it("is null for a farm with no row", () => {
    expect(greenhouseSiteFromRow(null)).toBeNull();
    expect(greenhouseSiteFromRow(undefined)).toBeNull();
  });

  it("refuses a row with no square rather than guessing", () => {
    expect(() => greenhouseSiteFromRow({ profile_id: "p" })).toThrow();
  });
});
