import { randomUUID } from "crypto";
import { beforeEach, describe, expect, it } from "vitest";
import { HOUSE_DOOR, HOUSE_PROBLEMS, STARTING_HOUSE_LAYOUT } from "@/lib/stackacres/house-layout";
import { __resetStackAcresHouseForTest, readStackAcresHouse, writeStackAcresHouse } from "./stackacres-house-store";
import { addStackAcresHouseItem, clearStackAcresHouse, placeStackAcresHouseItem, readStackAcres } from "./stackacres-service";

const token = () => `house-${randomUUID()}`;
beforeEach(() => __resetStackAcresHouseForTest());

describe("the player's house on the server", () => {
  it("shows the house as it came until something moves, then keeps the change", async () => {
    const me = token();
    expect((await readStackAcres(me)).house).toEqual(STARTING_HOUSE_LAYOUT);
    const moved = await placeStackAcresHouseItem(me, { id: "bed-1", to: { tx: 15, ty: 6 } });
    expect(moved.house.find((piece) => piece.id === "bed-1")).toMatchObject({ tx: 15, ty: 6 });
    expect((await readStackAcres(me)).house).toEqual(moved.house);
    expect((await readStackAcres(token())).house).toEqual(STARTING_HOUSE_LAYOUT);
  });

  it("adds a piece for free, and stores and returns one", async () => {
    const me = token();
    const before = await readStackAcres(me);
    const added = await addStackAcresHouseItem(me, { kind: "globe", tx: 3, ty: 4 });
    const globe = added.house.find((piece) => piece.kind === "globe")!;
    expect(globe).toMatchObject({ tx: 3, ty: 4 });
    expect(added.profile?.goldBalance).toBe(before.profile?.goldBalance);
    expect((await placeStackAcresHouseItem(me, { id: globe.id, to: null })).house.find((piece) => piece.id === globe.id)).toMatchObject({ tx: null, ty: null });
    expect((await placeStackAcresHouseItem(me, { id: globe.id, to: { tx: 14, ty: 8 } })).house.find((piece) => piece.id === globe.id)).toMatchObject({ tx: 14, ty: 8 });
  });

  it("clears the whole room and loses nothing", async () => {
    const me = token();
    const { house } = await clearStackAcresHouse(me);
    expect(house).toHaveLength(STARTING_HOUSE_LAYOUT.length);
    expect(house.every((piece) => piece.tx === null && piece.ty === null)).toBe(true);
  });

  it("refuses a bad square, a piece that isn't there and one too many, and changes nothing", async () => {
    const me = token();
    await expect(addStackAcresHouseItem(me, { kind: "vase", ...HOUSE_DOOR })).rejects.toMatchObject({ message: HOUSE_PROBLEMS.door, status: 409 });
    await expect(addStackAcresHouseItem(me, { kind: "vase", tx: 1, ty: 2 })).rejects.toMatchObject({ message: HOUSE_PROBLEMS.taken });
    await expect(placeStackAcresHouseItem(me, { id: "nope", to: null })).rejects.toMatchObject({ status: 404 });
    for (let i = 0; i < 4; i++) await addStackAcresHouseItem(me, { kind: "vase", tx: 13 + i, ty: 7 });
    await expect(addStackAcresHouseItem(me, { kind: "vase", tx: 13, ty: 8 })).rejects.toMatchObject({ message: HOUSE_PROBLEMS.max });
    expect((await readStackAcres(me)).house).toHaveLength(STARTING_HOUSE_LAYOUT.length + 4);
  });

  it("two moves at once both land, and a stale write is turned away", async () => {
    const me = token();
    await readStackAcres(me);
    await Promise.all([placeStackAcresHouseItem(me, { id: "bed-1", to: { tx: 15, ty: 6 } }), placeStackAcresHouseItem(me, { id: "plant-1", to: { tx: 1, ty: 7 } })]);
    const { house } = await readStackAcres(me);
    expect(house.find((piece) => piece.id === "bed-1")).toMatchObject({ ty: 6 });
    expect(house.find((piece) => piece.id === "plant-1")).toMatchObject({ ty: 7 });
    expect(await writeStackAcresHouse("someone", 0, house)).toBe(true);
    expect(await writeStackAcresHouse("someone", 0, [])).toBe(false);
    expect((await readStackAcresHouse("someone")).layout).toHaveLength(house.length);
  });
});
