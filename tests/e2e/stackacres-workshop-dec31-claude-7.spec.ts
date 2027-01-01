import { expect, test, type BrowserContext, type Locator, type Page } from "./fixtures";
import { admitGuest, tapCounter, standAt, tapWorld } from "./farm";
import { grant, must } from "./stackacres-api";

test.use({ hasTouch: true, isMobile: true, actionTimeout: 10_000 });

/** What the map calls when its building or counter is tapped. These tests are about the sheets, not the walk there. */
interface Handle {
  __stackacres: { scene: { callbacks: { onSignpostTap(): void; onRevivalTap(institution: "gym"): void } } };
}

const SIZES = [{ width: 844, height: 390 }, { width: 568, height: 320 }];
const LONG_REFUSAL = "That did not go through. Nothing was taken, so check your barn and try it again in a moment.";

async function openFarm(context: BrowserContext, page: Page) {
  await page.setViewportSize(SIZES[0]!);
  await page.addInitScript(() => {
    HTMLMediaElement.prototype.play = () => Promise.resolve();
    window.localStorage.setItem("sa-ray-welcomed", "1");
  });
  await page.goto("/games/stackacres");
  // The site's own menu has a Play button too, hidden behind this screen.
  await page.locator(".sa-play-content").getByRole("button", { name: /play/i }).first().click();
  await page.getByRole("button", { name: /Open farm save 1|Start a new farm in save slot 1/ }).click();
  await page.waitForFunction(() => "__stackacres" in window, null, { timeout: 60_000 });
}

/** Answers one action with a refusal, so a sheet has something long to say. */
async function refuse(page: Page, action: string) {
  await page.route("**/api/stackacres/actions", async (route) => {
    if (route.request().postDataJSON()?.action !== action) return route.fallback();
    await route.fulfill({ status: 409, json: { error: LONG_REFUSAL } });
  });
}

/** Scrolls the sheet to its end at each size and checks the message and the closing key are both whole. */
async function expectClear(page: Page, name: string, scroller: Locator, note: Locator, close: Locator) {
  for (const size of SIZES) {
    await page.setViewportSize(size);
    await scroller.evaluate((el) => el.scrollTo(0, el.scrollHeight));
    await expect.poll(() => scroller.evaluate((el) => el.scrollTop)).toBeGreaterThan(0);
    await page.screenshot({ path: test.info().outputPath(`${name}-${size.width}.png`) });
    const [said, key] = [(await note.boundingBox())!, (await close.boundingBox())!];
    const apart = said.x + said.width <= key.x || said.y >= key.y + key.height;
    expect(apart, `${name} at ${size.width}x${size.height}: message ${JSON.stringify(said)}, key ${JSON.stringify(key)}`).toBe(true);
    await expect(note).toBeInViewport({ ratio: 1 });
  }
  await close.click();
  await expect(close).toBeHidden();
}

test("the Workshop's message leaves Done in reach", async ({ context, page }) => {
  await grant(context, await admitGuest(context), "wood", 60);
  await openFarm(context, page);
  await tapCounter(page, "workshop", "workshop");
  const sheet = page.getByRole("dialog", { name: "The Workshop" });
  const loom = sheet.getByRole("article").filter({ has: page.getByRole("heading", { name: "Loom", exact: true }) });
  await loom.getByRole("button", { name: /^Build/ }).click();
  await expectClear(page, "workshop", sheet, sheet.getByText("Loom built."), sheet.getByRole("button", { name: "Done", exact: true }));
});

test("the Supply Board's refusal leaves Done in reach", async ({ context, page }) => {
  await grant(context, await admitGuest(context), "wood", 15);
  await must(context, { action: "place-machine", kind: "mill" });
  await must(context, { action: "request-contract" });
  await openFarm(context, page);
  await refuse(page, "pass-contract");
  await page.evaluate(() => (window as unknown as Handle).__stackacres.scene.callbacks.onSignpostTap());
  const sheet = page.getByRole("dialog", { name: "Supply Board" });
  await sheet.getByRole("button", { name: "Pass on this one" }).click();
  await expectClear(page, "supply-board", sheet, sheet.getByRole("alert"), sheet.getByRole("button", { name: "Done", exact: true }));
});

test("a repair's refusal leaves Done in reach", async ({ context, page }) => {
  const id = await admitGuest(context);
  await grant(context, id, "wood", 30);
  await grant(context, id, "stone", 15);
  const { profile } = await (await context.request.get("/api/profile")).json();
  await context.request.post("/api/admin/gold/adjust", { data: { profileId: profile.id, delta: 5_000 } });
  // The gym opens for repair once the shelter has had its first stage, which takes days of deliveries.
  await page.route(/\/api\/.*stackacres/, async (route) => {
    const response = await route.fetch();
    const body = (await response.text()).replace(/"shelter":0(?=[^{}]*"safety")/g, '"shelter":1');
    await route.fulfill({ response, body });
  });
  await openFarm(context, page);
  await refuse(page, "repair-institution");
  await page.evaluate(() => (window as unknown as Handle).__stackacres.scene.callbacks.onRevivalTap("gym"));
  const sheet = page.getByRole("dialog").filter({ hasText: "Town Revival" });
  await sheet.getByRole("button", { name: "Repair it" }).click();
  await expectClear(page, "revival", sheet, sheet.getByRole("alert"), sheet.getByRole("button", { name: "Done", exact: true }));
});

test("the Market Booth's message stays below its header", async ({ context, page }) => {
  const id = await admitGuest(context);
  for (const fish of ["trout", "bluegill", "catfish"]) await grant(context, id, fish, 12);
  await grant(context, id, "wood", 5);
  await must(context, { action: "selling-license" });
  await must(context, { action: "build-market-booth" });
  await openFarm(context, page);
  await standAt(page, "city", { x: 824, y: 728 });
  await tapWorld(page, { x: 824, y: 694 });
  const store = page.getByRole("dialog", { name: "Market Booth" });
  await refuse(page, "sell");
  await store.getByRole("button", { name: "Sell 1", exact: true }).first().click();
  await expectClear(page, "market-booth", store.locator(".sa-store-panel"), store.getByRole("alert"), store.getByRole("button", { name: "Close", exact: true }));
});
