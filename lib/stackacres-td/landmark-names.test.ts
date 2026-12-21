import { describe, expect, it } from "vitest";
import { nameOfPerson, nameOfTag } from "./landmark-names";

describe("landmark names", () => {
  it("names the buildings the farmer uses", () => {
    expect(nameOfTag("barn")).toBe("Barn");
    expect(nameOfTag("supply-bus")).toBe("Supply Truck");
    expect(nameOfTag("inn")).toBe("City Inn & Lantern Lounge");
  });

  it("says what the cave's trail sign says, and where the tags are sold", () => {
    expect(nameOfTag("trail")).toBe("Deep Woods Trail. Hunting Tags are sold at the Supply Store.");
  });

  it("names a townsperson's house and door after them", () => {
    expect(nameOfTag("home:mabel")).toBe("Mabel's House");
    expect(nameOfTag("door:gus")).toBe("Gus's House");
    expect(nameOfTag("door:manager")).toBe("Market Manager's House");
  });

  it("leaves trees, stones and ground alone", () => {
    expect(nameOfTag("tree:oak-3")).toBeNull();
    expect(nameOfTag("stone:12")).toBeNull();
    expect(nameOfTag("thicket")).toBeNull();
    expect(nameOfTag("land:brush")).toBeNull();
  });

  it("says who a helper is, and capitalises everyone else", () => {
    expect(nameOfPerson("earl")).toBe("Earl, hired hand");
    expect(nameOfPerson("cora")).toBe("Cora, seed seller");
    expect(nameOfPerson("pierre")).toBe("Pierre");
  });
});
