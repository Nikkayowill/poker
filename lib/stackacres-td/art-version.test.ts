import { describe, expect, it } from "vitest";
import { versionedArt } from "./art-version";

const versions = { "common/sprites.png": "a1b2c3d4", "areas/city/area.json": "0f0f0f0f" };

describe("asking for the map's art by its hash", () => {
  it("puts a file's hash on the end of its address", () => {
    expect(versionedArt("/stackacres-td/common/sprites.png", versions)).toBe("/stackacres-td/common/sprites.png?v=a1b2c3d4");
    expect(versionedArt("/stackacres-td/areas/city/area.json", versions)).toBe("/stackacres-td/areas/city/area.json?v=0f0f0f0f");
  });

  it("leaves the path itself alone, so the file is found whether or not the server knows about the hash", () => {
    const asked = versionedArt("/stackacres-td/common/sprites.png", versions);
    expect(asked.split("?")[0]).toBe("/stackacres-td/common/sprites.png");
  });

  it("asks plainly for a file it has no hash for", () => {
    expect(versionedArt("/stackacres-td/common/new-thing.png", versions)).toBe("/stackacres-td/common/new-thing.png");
    expect(versionedArt("/stackacres-td/common/sprites.png", {})).toBe("/stackacres-td/common/sprites.png");
  });

  it("leaves alone anything outside the map's art, and anything that already has a query", () => {
    expect(versionedArt("/audio/stackacres/seasons/waiting.mp3", versions)).toBe("/audio/stackacres/seasons/waiting.mp3");
    expect(versionedArt("blob:http://x/1", versions)).toBe("blob:http://x/1");
    expect(versionedArt("/stackacres-td/common/sprites.png?x=1", versions)).toBe("/stackacres-td/common/sprites.png?x=1");
  });
});
