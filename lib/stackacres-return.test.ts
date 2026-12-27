import { describe, expect, it } from "vitest";
import { cameFromFarmSite, hasStackAcresReturn, keepStackAcresReturn, stackAcresReturnHref } from "./stackacres-return";

describe("the Lounge return flag", () => {
  it("is read from the query", () => {
    expect(hasStackAcresReturn("?from=stackacres")).toBe(true);
    expect(hasStackAcresReturn("?table=abc&from=stackacres")).toBe(true);
    expect(hasStackAcresReturn("?from=elsewhere")).toBe(false);
    expect(hasStackAcresReturn("")).toBe(false);
  });

  it("rides along on a table and back to the lobby", () => {
    expect(keepStackAcresReturn("/?table=abc", "?from=stackacres")).toBe("/?table=abc&from=stackacres");
    expect(keepStackAcresReturn("/", "?table=abc&from=stackacres")).toBe("/?from=stackacres");
  });

  it("leads back to the address the player came from", () => {
    expect(hasStackAcresReturn("?from=stackacres-site")).toBe(true);
    expect(cameFromFarmSite("?from=stackacres-site")).toBe(true);
    expect(cameFromFarmSite("?from=stackacres")).toBe(false);
    expect(keepStackAcresReturn("/?table=abc", "?from=stackacres-site")).toBe("/?table=abc&from=stackacres-site");
    expect(stackAcresReturnHref("?from=stackacres-site")).toBe("https://farm.stackchips.app/?lounge=1");
    expect(stackAcresReturnHref("?from=stackacres")).toBe("/games/stackacres?lounge=1");
  });

  it("leaves a plain visit alone", () => {
    expect(keepStackAcresReturn("/?table=abc", "")).toBe("/?table=abc");
    expect(keepStackAcresReturn("/", "?table=abc")).toBe("/");
  });
});
