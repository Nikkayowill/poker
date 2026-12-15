import { describe, expect, it } from "vitest";
import { hasStackAcresReturn, keepStackAcresReturn } from "./stackacres-return";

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

  it("leaves a plain visit alone", () => {
    expect(keepStackAcresReturn("/?table=abc", "")).toBe("/?table=abc");
    expect(keepStackAcresReturn("/", "?table=abc")).toBe("/");
  });
});
