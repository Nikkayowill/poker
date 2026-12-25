/**
 * The exact taps that put StackAcres on a phone's home screen, per browser, and how to get out of the
 * browser built into Facebook, Instagram or TikTok first (it cannot add anything to a home screen). Pure, so the
 * wording for each browser is pinned by tests.
 */

export type PhoneBrowser =
  | "in-app"
  | "ios-safari"
  | "ios-chrome"
  | "ios-other"
  | "android-chrome"
  | "android-samsung"
  | "android-firefox"
  | "android-other";

export interface PhoneEnvironment {
  os: "ios" | "android";
  browser: PhoneBrowser;
  /** The app whose built-in browser this is, when it is one. */
  app: "Facebook" | "Instagram" | "Messenger" | "TikTok" | null;
  tablet: boolean;
  /** Safari's major version, when the browser says. */
  safariVersion: number | null;
}

export interface GuideStep {
  text: string;
  /** What to do if the screen does not match. */
  hint?: string;
  icon: "more" | "dots" | "share" | "add" | "check" | "open" | "menu";
}

function hostApp(ua: string): PhoneEnvironment["app"] {
  if (/instagram/i.test(ua)) return "Instagram";
  if (/musical_ly|BytedanceWebview|trill_|TikTok/i.test(ua)) return "TikTok";
  if (/messenger|FB_IAB\/(Orca|MESSENGER)|FBAN\/Messenger/i.test(ua)) return "Messenger";
  if (/FBAN|FBAV|FB_IAB/.test(ua)) return "Facebook";
  return null;
}

/** Null on anything that is not a phone or tablet. */
export function phoneEnvironment(userAgent: string, maxTouchPoints = 0): PhoneEnvironment | null {
  const ua = userAgent;
  const iPadAsMac = /Macintosh/.test(ua) && maxTouchPoints > 1;
  const ios = /iPhone|iPad|iPod/.test(ua) || iPadAsMac;
  if (!ios && !/Android/.test(ua)) return null;

  const app = hostApp(ua);
  const tablet = iPadAsMac || /iPad/.test(ua) || (!ios && !/Mobile/.test(ua));
  const version = /Version\/(\d+)/.exec(ua);
  const safariVersion = ios && version ? Number(version[1]) : null;

  let browser: PhoneBrowser;
  if (app) browser = "in-app";
  else if (ios) {
    if (/CriOS/.test(ua)) browser = "ios-chrome";
    else if (/FxiOS|EdgiOS|OPiOS|GSA\//.test(ua) || !/Safari/.test(ua)) browser = "ios-other";
    else browser = "ios-safari";
  } else if (/SamsungBrowser/.test(ua)) browser = "android-samsung";
  else if (/Firefox/.test(ua)) browser = "android-firefox";
  else if (/; wv\)|EdgA|OPR\//.test(ua) || !/Chrome/.test(ua)) browser = "android-other";
  else browser = "android-chrome";

  return { os: ios ? "ios" : "android", browser, app, tablet, safariVersion };
}

/** The browser to send someone to when this one cannot do it, or null when it can. */
export function betterBrowser(env: PhoneEnvironment): "Safari" | "Chrome" | null {
  if (env.browser === "in-app") return env.os === "ios" ? "Safari" : "Chrome";
  if (env.browser === "ios-other") return "Safari";
  if (env.browser === "android-other") return "Chrome";
  return null;
}

const OPEN_ICON: GuideStep = { icon: "check", text: "Close the browser, tap the new StackAcres icon and turn your phone sideways." };

export function homeScreenSteps(env: PhoneEnvironment): GuideStep[] {
  const add: GuideStep = {
    icon: "add",
    text: "Choose Add to Home Screen.",
    hint: "Not there? Scroll down, or tap View More.",
  };
  const confirm: GuideStep = { icon: "check", text: "Tap Add.", hint: "If you see Open as Web App, leave it on." };

  switch (env.browser) {
    case "ios-safari": {
      if (env.tablet) return [{ icon: "share", text: "Tap the Share button at the top of Safari." }, add, confirm, OPEN_ICON];
      if (env.safariVersion !== null && env.safariVersion >= 26) {
        return [
          {
            icon: "more",
            text: "Tap the ••• button at the bottom of Safari.",
            hint: "See a square with an arrow in the bar instead? Tap it and skip the next step.",
          },
          { icon: "share", text: "Tap Share." },
          add,
          confirm,
          OPEN_ICON,
        ];
      }
      return [{ icon: "share", text: "Tap the Share button (a square with an arrow) in Safari." }, add, confirm, OPEN_ICON];
    }
    case "ios-chrome":
      return [{ icon: "share", text: "Tap the Share button at the right of the address bar." }, add, confirm, OPEN_ICON];
    case "android-chrome":
      return [
        { icon: "dots", text: "Tap ⋮ at the top right of Chrome." },
        { icon: "add", text: "Choose Add to Home screen.", hint: "It may say Install app instead." },
        { icon: "check", text: "Tap Install.", hint: "It may say Add." },
        OPEN_ICON,
      ];
    case "android-samsung":
      return [
        { icon: "menu", text: "Tap ☰ at the bottom right." },
        { icon: "add", text: "Choose Add page to, then Home screen." },
        { icon: "check", text: "Tap Add." },
        OPEN_ICON,
      ];
    case "android-firefox":
      return [
        { icon: "dots", text: "Tap ⋮ in Firefox." },
        { icon: "add", text: "Choose Add to Home screen.", hint: "It may say Install." },
        { icon: "check", text: "Tap Add." },
        OPEN_ICON,
      ];
    default:
      return [];
  }
}

/** The taps that move the page out of an app's built-in browser. */
export function leaveAppSteps(env: PhoneEnvironment): GuideStep[] {
  const target = env.os === "ios" ? "Safari" : "Chrome";
  return [
    { icon: "more", text: "Tap the ••• or ⋮ button in the top or bottom corner." },
    {
      icon: "open",
      text: `Choose Open in ${target}.`,
      hint: "It may say Open in external browser, or Open in browser.",
    },
  ];
}

/** An intent link that asks Android to open the page in Chrome. Some apps ignore it, so the steps stay up. */
export function chromeIntentUrl(url: string): string {
  const { host, pathname, search } = new URL(url);
  return `intent://${host}${pathname}${search}#Intent;scheme=https;package=com.android.chrome;S.browser_fallback_url=${encodeURIComponent(url)};end`;
}
