import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { GET } from "@/app/stackacres-site/[file]/route";
import { isInstalledWindow, type WindowKind } from "./installed";

const TAB: WindowKind = { standalone: false, fullscreen: false, askedForFullscreen: false, touch: true, iosHomeScreen: false };

describe("isInstalledWindow", () => {
  it("knows an installed app with or without the status bar, and an iPhone's home screen", () => {
    expect(isInstalledWindow({ ...TAB, standalone: true })).toBe(true);
    expect(isInstalledWindow({ ...TAB, fullscreen: true })).toBe(true);
    expect(isInstalledWindow({ ...TAB, iosHomeScreen: true })).toBe(true);
  });
  it("does not take a tab for the app because it is full screen", () => {
    expect(isInstalledWindow(TAB)).toBe(false);
    expect(isInstalledWindow({ ...TAB, fullscreen: true, askedForFullscreen: true })).toBe(false);
    expect(isInstalledWindow({ ...TAB, fullscreen: true, touch: false })).toBe(false);
  });
});

describe("the farm's manifests", () => {
  it("both ask for the whole screen, and fall back to an app window", async () => {
    const own = await GET(new Request("https://farm.test/"), { params: Promise.resolve({ file: "manifest.webmanifest" }) });
    for (const manifest of [JSON.parse(readFileSync("public/stackacres.webmanifest", "utf8")), await own.json()]) {
      expect(manifest.display_override).toEqual(["fullscreen", "standalone"]);
      expect(manifest.display).toBe("standalone");
    }
  });
});
