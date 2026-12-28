import { describe, expect, it } from "vitest";
import {
  isStackAcresSiteHost,
  siblingOrigin,
  STACKACRES_SITE_HOST,
  STACKACRES_SITE_ORIGIN,
  STACKCHIPS_ORIGIN,
  stackAcresSiteRedirects,
  stackAcresSiteRewrites,
} from "./site";

const everyRule = [...stackAcresSiteRewrites(), ...stackAcresSiteRedirects()];
const pages = new RegExp(`^${stackAcresSiteRedirects()[1].source.replace("/:page(", "/(")}$`);

describe("StackAcres' own address", () => {
  it("is told apart from StackChips by its exact host", () => {
    expect(isStackAcresSiteHost(STACKACRES_SITE_HOST.toUpperCase())).toBe(true);
    for (const host of ["www.stackchips.app", `x${STACKACRES_SITE_HOST}`, `${STACKACRES_SITE_HOST}.evil.example`, null]) {
      expect(isStackAcresSiteHost(host)).toBe(false);
    }
  });

  it("only ever answers for that host, so StackChips pages are untouched", () => {
    expect(everyRule.length).toBeGreaterThan(5);
    for (const rule of everyRule) {
      expect(rule.has).toHaveLength(1);
      const host = new RegExp(`^${rule.has[0].value}$`);
      expect(host.test(STACKACRES_SITE_HOST)).toBe(true);
      expect(host.test("www.stackchips.app")).toBe(false);
      expect(host.test(STACKACRES_SITE_HOST.replace(".", "-"))).toBe(false);
    }
  });

  it("shows the farm at / and sends every StackChips page to StackChips", () => {
    expect(stackAcresSiteRewrites()[0]).toMatchObject({ source: "/", destination: "/games/stackacres" });
    for (const page of ["/store", "/games/chess", "/legal/terms", "/leaderboard", "/admin", "/opengraph-image"]) {
      expect(pages.test(page), page).toBe(true);
    }
  });

  it("keeps API calls, sign-in returns and files at the farm's address", () => {
    for (const path of ["/", "/api/stackacres", "/auth/callback", "/_next/static/a.js", "/sw.js", "/icons/icon-192.png", "/audio/stackacres/sfx/hoe.mp3"]) {
      expect(pages.test(path), path).toBe(false);
    }
  });

  it("pairs the two addresses and no others", () => {
    expect(siblingOrigin(STACKACRES_SITE_ORIGIN)).toBe(STACKCHIPS_ORIGIN);
    expect(siblingOrigin(STACKCHIPS_ORIGIN)).toBe(STACKACRES_SITE_ORIGIN);
    for (const origin of ["https://stackchips.app", "https://evil.stackchips.app", "http://www.stackchips.app", "null", null]) {
      expect(siblingOrigin(origin)).toBeNull();
    }
  });
});
