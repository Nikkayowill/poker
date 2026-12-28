import { describe, expect, it } from "vitest";
import { FARM_ERROR_COPY, farmErrorKind } from "./farm-error";

describe("farmErrorKind", () => {
  it("reads a page left open across a release as an update, however the browser words it", () => {
    const chunk = Object.assign(new Error("Loading chunk 482 failed."), { name: "ChunkLoadError" });
    expect(farmErrorKind(chunk)).toBe("update");
    expect(farmErrorKind(new TypeError("Failed to fetch dynamically imported module: https://x/_next/static/chunks/a.js"))).toBe("update");
    expect(farmErrorKind(new TypeError("Importing a module script failed."))).toBe("update");
    expect(farmErrorKind(new Error("Failed to load chunk /_next/static/chunks/abc.js"))).toBe("update");
  });

  it("reads everything else as a fault", () => {
    expect(farmErrorKind(new TypeError("Cannot read properties of undefined (reading 'length')"))).toBe("crash");
    expect(farmErrorKind("boom")).toBe("crash");
    expect(farmErrorKind(null)).toBe("crash");
    expect(farmErrorKind({ digest: "1303204135" })).toBe("crash");
  });

  it("tells the player their farm is safe either way", () => {
    for (const copy of Object.values(FARM_ERROR_COPY)) expect(copy.saved).toMatch(/farm is saved/);
  });
});
