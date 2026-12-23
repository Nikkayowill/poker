import { expect as check, test as base, type APIRequestContext, type Browser, type BrowserContext } from "@playwright/test";
import { growDayAt } from "@/lib/stackacres/clock";

/**
 * Closes the first-run spotlight tour the moment it appears.
 *
 * lib/onboarding/use-onboarding-tour.ts fires a driver.js tour for any
 * profile without `onboardingTourCompletedAt`, which every guest a spec
 * creates is, and its overlay is a full-viewport SVG that swallows the click
 * on whatever the spec meant to press. The spec then sits there until it
 * times out. That is not a product bug -- the tour is supposed to be in
 * front -- but no spec accounted for it, and it is why most of this suite
 * could not get past its first interaction.
 *
 * Watched rather than dismissed at a point each spec picks: there are two
 * tours (lobby and table, see lib/onboarding/tour-steps.ts) and each waits
 * for its own targets to be on screen first, so the moment one shows up
 * differs per spec. Observing removes the timing question entirely.
 *
 * Clicking the tour's own close button, not Escape. Escape closes the tour,
 * but it also closes whatever the app has open behind it -- it shut the
 * notification panel that `/?notifications=1` had just opened.
 */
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
  // This runs before the document has an element to observe.
  if (document.documentElement) watch();
  else document.addEventListener("DOMContentLoaded", watch, { once: true });
}

/**
 * The shared `test` for this suite. Import it instead of @playwright/test.
 *
 * The tour watcher is installed in two places on purpose. The `context`
 * fixture covers the default `page`, and `browser.newContext` is wrapped
 * because roughly half these specs build their own context to set a viewport
 * (every table spec does) and a context made that way never passes through a
 * fixture at all.
 *
 * Nothing here covers the tour itself. A spec written for it should import
 * `test` from @playwright/test directly.
 */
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

/** Whether it rains on a farm's growing day, and on the next. */
export interface FarmWeather {
  readonly today: boolean;
  readonly tomorrow: boolean;
}

/**
 * A guest let into StackAcres whose farm has the weather a spec needs. Rain is rolled per farm and waters
 * crops by itself, so a spec about dry ground has to ask for it. A guest with the wrong weather is dropped
 * for a new one. `context` is left signed in as the one kept, with its first morning already begun.
 */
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
