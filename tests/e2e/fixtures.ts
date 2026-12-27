import { expect as check, test as base, type APIRequestContext, type Browser, type BrowserContext } from "@playwright/test";
import { growDayAt } from "@/lib/stackacres/clock";

function closeTourOnSight() {
  const CLOSE = ".driver-popover-close-btn";
  const close = () => {
    document.querySelector<HTMLElement>(CLOSE)?.click();
  };
  const watch = () => {
    close();
    new MutationObserver(close).observe(document.documentElement, {
      childList: true,
      subtree: true,
    });
  };
  if (document.documentElement) watch();
  else document.addEventListener("DOMContentLoaded", watch, { once: true });
}

export const test = base.extend<{ context: BrowserContext }, { browser: Browser }>({
  // `provide`, not the conventional `use`: it is a positional callback, and
  // eslint-plugin-react-hooks reads a call to anything named `use` as a React
  // hook and fails the rules-of-hooks check on it.
  context: async ({ context }, provide) => {
    await context.addInitScript(closeTourOnSight);
    await provide(context);
  },

  browser: [async ({ browser }, provide) => {
    const openContext = browser.newContext.bind(browser);
    browser.newContext = async (options) => {
      const context = await openContext(options);
      await context.addInitScript(closeTourOnSight);
      return context;
    };
    try {
      await provide(browser);
    } finally {
      browser.newContext = openContext;
    }
  }, { scope: "worker" }],
});

export interface FarmWeather {
  readonly today: boolean;
  readonly tomorrow: boolean;
}

export async function admitWithWeather(
  context: BrowserContext,
  admin: APIRequestContext,
  wanted: (weather: FarmWeather) => boolean = (weather) => !weather.today && !weather.tomorrow,
): Promise<{ id: string; goldBalance: number }> {
  for (let attempt = 0; attempt < 100; attempt += 1) {
    await context.clearCookies();
    const created = await context.request.post("/api/profile");
    check(created.ok()).toBe(true);
    const { profile } = (await created.json()) as { profile: { id: string; goldBalance: number } };
    check((await admin.post("/api/admin/stackacres-access", { data: { profileId: profile.id, allowed: true } })).ok()).toBe(true);
    const begun = await context.request.post("/api/stackacres/actions", { data: { action: "begin-day" } });
    check(begun.ok()).toBe(true);
    const farm = (await begun.json()) as { rainyDays: number[]; clock: { offsetMs: number; serverNowMs: number } };
    const day = growDayAt(farm.clock.serverNowMs, farm.clock.offsetMs);
    if (wanted({ today: farm.rainyDays.includes(day), tomorrow: farm.rainyDays.includes(day + 1) })) return profile;
  }
  throw new Error("no farm with that weather in 100 tries");
}

export {
  expect,
  type APIRequestContext,
  type Browser,
  type BrowserContext,
  type Locator,
  type Page,
  type Request,
  type Response,
  type Route,
} from "@playwright/test";
