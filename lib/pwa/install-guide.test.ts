import { describe, expect, it } from "vitest";
import { betterBrowser, chromeIntentUrl, homeScreenSteps, phoneEnvironment } from "./install-guide";

const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko)";
const ANDROID = "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko)";

const UA = {
  safari26: `${IPHONE} Version/26.1 Mobile/15E148 Safari/604.1`,
  safari18: `${IPHONE} Version/18.5 Mobile/15E148 Safari/604.1`,
  iosChrome: `${IPHONE} CriOS/141.0 Mobile/15E148 Safari/604.1`,
  iosFirefox: `${IPHONE} FxiOS/140.0 Mobile/15E148 Safari/605.1.15`,
  iosFacebook: `${IPHONE} Mobile/15E148 [FBAN/FBIOS;FBAV/520.0;]`,
  iosInstagram: `${IPHONE} Mobile/15E148 Instagram 390.0.0.0`,
  iosTikTok: `${IPHONE} Mobile/15E148 musical_ly_39.0.0 BytedanceWebview/d8a21c6`,
  androidTikTok: `${ANDROID.replace("K)", "K; wv)")} Version/4.0 Chrome/141.0 Mobile Safari/537.36 trill_390000 BytedanceWebview/d8a21c6`,
  androidChrome: `${ANDROID} Chrome/141.0.0.0 Mobile Safari/537.36`,
  androidSamsung: `${ANDROID} SamsungBrowser/28.0 Chrome/130.0.0.0 Mobile Safari/537.36`,
  androidFirefox: "Mozilla/5.0 (Android 14; Mobile; rv:140.0) Gecko/140.0 Firefox/140.0",
  androidFacebook: `${ANDROID.replace("K)", "K; wv)")} Version/4.0 Chrome/141.0 Mobile Safari/537.36 [FB_IAB/FB4A;FBAV/520.0;]`,
  desktop: "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0 Safari/537.36",
};

const env = (ua: string) => phoneEnvironment(ua, 5)!;
const words = (ua: string) => homeScreenSteps(env(ua)).map((step) => step.text).join(" ");

describe("phoneEnvironment", () => {
  it.each([
    ["safari26", "ios-safari"],
    ["iosChrome", "ios-chrome"],
    ["iosFirefox", "ios-other"],
    ["iosFacebook", "in-app"],
    ["iosInstagram", "in-app"],
    ["iosTikTok", "in-app"],
    ["androidTikTok", "in-app"],
    ["androidChrome", "android-chrome"],
    ["androidSamsung", "android-samsung"],
    ["androidFirefox", "android-firefox"],
    ["androidFacebook", "in-app"],
  ] as const)("reads %s as %s", (name, browser) => {
    expect(env(UA[name]).browser).toBe(browser);
  });

  it("is null on a desktop", () => {
    expect(phoneEnvironment(UA.desktop, 0)).toBeNull();
  });
});

describe("homeScreenSteps", () => {
  it("starts from the ••• button on Safari 26 and from Share before it", () => {
    expect(homeScreenSteps(env(UA.safari26))[0].text).toContain("•••");
    expect(homeScreenSteps(env(UA.safari18))[0].text).toContain("Share");
  });

  it("uses each browser's own menu", () => {
    expect(words(UA.androidChrome)).toContain("⋮");
    expect(words(UA.androidSamsung)).toContain("☰");
    expect(words(UA.iosChrome)).toContain("address bar");
  });

  it("sends an app's browser and unsupported browsers elsewhere first", () => {
    expect(betterBrowser(env(UA.iosFacebook))).toBe("Safari");
    expect(betterBrowser(env(UA.androidFacebook))).toBe("Chrome");
    expect(betterBrowser(env(UA.iosFirefox))).toBe("Safari");
    expect(betterBrowser(env(UA.safari26))).toBeNull();
  });
});

describe("chromeIntentUrl", () => {
  it("keeps the path and falls back to the same page", () => {
    const url = chromeIntentUrl("https://stackchips.app/games/stackacres?x=1");
    expect(url.startsWith("intent://stackchips.app/games/stackacres?x=1#Intent;")).toBe(true);
    expect(url).toContain("S.browser_fallback_url=https%3A%2F%2Fstackchips.app");
  });
});
