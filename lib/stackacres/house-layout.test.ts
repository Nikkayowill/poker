import { describe, expect, it } from "vitest";
import frames from "@/public/stackacres-td/areas/farmhouse/pieces.json";
import room from "@/public/stackacres-td/areas/farmhouse/area.json";
import {
  composeHouse, emptiedHouse, HOUSE_DOOR, HOUSE_ITEM_KINDS, HOUSE_ITEMS, houseFrameName, houseLayoutProblem, housePieceAt, housePieces, houseSquareFor, houseStandingSquare, parseHouseLayout, STARTING_HOUSE_LAYOUT, withHousePiece,
  type HouseItemKind, type HousePlacement,
} from "./house-layout";

const empty: HousePlacement[] = [];
const put = (kind: HouseItemKind, tx: number, ty: number, id = "new"): HousePlacement => ({ id, kind, tx, ty });

describe("the player's house", () => {
  it("starts with a floor its own rules allow, and may be emptied completely", () => {
    expect(houseLayoutProblem(STARTING_HOUSE_LAYOUT)).toBeNull();
    const bare = emptiedHouse(STARTING_HOUSE_LAYOUT);
    expect(houseLayoutProblem(bare)).toBeNull();
    expect(bare).toHaveLength(STARTING_HOUSE_LAYOUT.length);
    expect(composeHouse(room as never as Parameters<typeof composeHouse>[0], bare).props).toHaveLength(0);
  });

  it("has a picture for every piece, whichever way it faces", () => {
    for (const kind of HOUSE_ITEM_KINDS) {
      const names = kind === "chair" || kind === "armchair" ? [`${kind}-l`, `${kind}-r`] : [kind];
      for (const name of names) {
        expect(housePieces(name).length, name).toBeGreaterThan(0);
        for (const part of housePieces(name)) expect(frames.frames, name).toHaveProperty([part.frame]);
      }
    }
  });

  it("can find room for every kind in an empty house", () => {
    for (const kind of HOUSE_ITEM_KINDS) {
      const row = HOUSE_ITEMS[kind].on === "wall" ? 1 : 4;
      expect(houseLayoutProblem([put(kind, 3, row)]), kind).toBeNull();
    }
  });

  it("slides a piece inside the room wherever the tap lands, and hangs a wall piece on the wall", () => {
    for (const kind of HOUSE_ITEM_KINDS) {
      for (let ty = -2; ty < 14; ty++) for (let tx = -2; tx < 23; tx++) {
        const at = houseSquareFor(kind, { tx, ty });
        expect(["edge", "wall"], `${kind} from ${tx},${ty}`).not.toContain(houseLayoutProblem([put(kind, at.tx, at.ty)]));
      }
    }
    expect(houseSquareFor("sofa", { tx: 5, ty: 5 })).toEqual({ tx: 4, ty: 5 });
    expect(houseSquareFor("map", { tx: 5, ty: 8 })).toEqual({ tx: 5, ty: 1 });
  });

  it("says why a piece can't stand somewhere", () => {
    expect(houseLayoutProblem([put("sofa", 17, 4)])).toBe("edge");
    expect(houseLayoutProblem([put("sofa", 3, 1)])).toBe("edge");
    expect(houseLayoutProblem([put("map", 3, 4)])).toBe("wall");
    expect(houseLayoutProblem([put("vase", HOUSE_DOOR.tx, HOUSE_DOOR.ty)])).toBe("door");
    expect(houseLayoutProblem([put("vase", 3, 4, "a"), put("globe", 3, 4, "b")])).toBe("taken");
    expect(houseLayoutProblem(Array.from({ length: 5 }, (_, i) => put("vase", 3 + i, 4, `v${i}`)))).toBe("max");
  });

  it("lets furniture stand on a rug but not one rug on another", () => {
    expect(houseLayoutProblem([put("rug-blue", 3, 4, "a"), put("vase", 4, 5, "b")])).toBeNull();
    expect(houseLayoutProblem([put("rug-blue", 3, 4, "a"), put("rug-red", 5, 5, "b")])).toBe("taken");
  });

  it("keeps the bed, stove and mirror within reach, and steps the farmer out of a corner that was closed off", () => {
    const boxed = [put("stove", 1, 2, "s"), put("vase", 1, 3, "a")];
    expect(houseLayoutProblem(boxed)).toBe("path");
    const corner = [put("vase", 2, 2, "a"), put("vase", 1, 3, "b")];
    expect(houseLayoutProblem(corner)).toBeNull();
    expect(houseStandingSquare(corner, { tx: 1, ty: 2 })).toEqual({ tx: 2, ty: 3 });
    expect(houseStandingSquare(corner, { tx: 6, ty: 6 })).toEqual({ tx: 6, ty: 6 });
    expect(houseStandingSquare([put("sofa", 5, 6)], { tx: 6, ty: 6 })).toEqual({ tx: 6, ty: 5 });
  });

  it("picks the piece that was tapped, by its picture as well as its square", () => {
    expect(housePieceAt(STARTING_HOUSE_LAYOUT, { tx: 3, ty: 5 })?.kind).toBe("table");
    expect(housePieceAt(STARTING_HOUSE_LAYOUT, { tx: 9, ty: 5 })?.kind).toBe("coffee-table");
    expect(housePieceAt(STARTING_HOUSE_LAYOUT, { tx: 9, ty: 7 })?.kind).toBe("rug-purple");
    expect(housePieceAt(STARTING_HOUSE_LAYOUT, { tx: 4, ty: 1 })?.kind).toBe("window");
    expect(housePieceAt(STARTING_HOUSE_LAYOUT, { tx: 1, ty: 1 })?.kind).toBe("fridge");
    expect(housePieceAt(empty, { tx: 5, ty: 5 })).toBeNull();
  });

  it("turns a chair to the table beside it", () => {
    const [left, right] = STARTING_HOUSE_LAYOUT.filter((piece) => piece.kind === "chair");
    expect([left, right].map((chair) => houseFrameName(STARTING_HOUSE_LAYOUT, chair))).toEqual(["chair-r", "chair-l"]);
  });

  it("carries the light, the tap and the solid squares with the piece", () => {
    const moved = withHousePiece(STARTING_HOUSE_LAYOUT, put("bed", 15, 6, "bed-1"));
    expect(houseLayoutProblem(moved)).toBeNull();
    const spec = composeHouse(room as never as { props: { tag?: string; blocks: [number, number][] }[]; blocked: [number, number][]; lights: { kind: string; x: number; y: number }[] }, moved);
    expect(spec.props.find((prop) => prop.tag === "bed")?.blocks).toEqual([[15, 6], [16, 6], [15, 7], [16, 7]]);
    expect(spec.props.filter((prop) => prop.tag).map((prop) => prop.tag).sort()).toEqual(["bed", "farmhouse", "mirror"]);
    expect(spec.lights).toHaveLength(room.lights.length + 3);
  });

  it("drops pieces it can't read and keeps the rest of a save", () => {
    expect(parseHouseLayout([{ id: "a", kind: "vase", tx: 3, ty: 4 }, { id: "b", kind: "hot-tub", tx: 1, ty: 1 }, null, { id: "c", kind: "globe", tx: null, ty: null }]))
      .toEqual([{ id: "a", kind: "vase", tx: 3, ty: 4 }, { id: "c", kind: "globe", tx: null, ty: null }]);
    expect(parseHouseLayout("nonsense")).toEqual([]);
  });
});
