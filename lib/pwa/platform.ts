export type InstallPlatform = "ios" | "android" | "other";

/** iPadOS 13+ reports a desktop Safari UA; touch points tell it apart from a Mac. */
export function installPlatform(userAgent: string, maxTouchPoints = 0): InstallPlatform {
  const ua = userAgent.toLowerCase();
  if (/iphone|ipad|ipod/.test(ua)) return "ios";
  if (/macintosh/.test(ua) && maxTouchPoints > 1) return "ios";
  if (/android/.test(ua)) return "android";
  return "other";
}

export function installShortStep(platform: InstallPlatform): string {
  if (platform === "ios") return "Share → Add to Home Screen";
  if (platform === "android") return "Browser menu → Add to Home screen";
  return "Open it on your phone, then add it to your home screen";
}
