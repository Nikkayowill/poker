import { expect, test } from "./fixtures";
import { enterFarm, grantAccess, standAt, tapSettledWorld, unlockAdmin } from "./farm";

test.use({ hasTouch: true });

interface Ticket { by: string | null; step: string; scores: Record<string, number> }

test("an expired bakery station says what was lost, what is kept and where to start again", async ({ context, page }) => {
  // Waits out two real station clocks.
  test.setTimeout(260_000);
  await page.setViewportSize({ width: 844, height: 390 });
  const { profile } = (await (await context.request.post("/api/profile")).json()) as { profile: { id: string } };
  await unlockAdmin(context.request);
  await grantAccess(context.request, profile.id);
  expect((await context.request.post("/api/profile/onboarding")).ok()).toBe(true);
  await page.addInitScript(() => {
    HTMLMediaElement.prototype.play = () => Promise.resolve();
    window.localStorage.setItem("sa-ray-welcomed", "1");
  });
  expect((await context.request.post("/api/stackacres/actions", { data: { action: "begin-day" } })).ok()).toBe(true);
  await enterFarm(page);
  await page.setViewportSize({ width: 568, height: 320 });
  await standAt(page, "city", { x: 1728, y: 680 });
  await tapSettledWorld(page, { x: 1728, y: 624 });
  await page.getByRole("dialog", { name: "The bakery is for sale" }).getByRole("button", { name: "Work a shift" }).click();
  await page.getByRole("dialog", { name: "Restaurant manager" }).getByRole("button", { name: "I'll get to work" }).click();
  await standAt(page, "restaurant", { x: 200, y: 72 });
  const ticket = async () => {
    const farm = (await (await context.request.get("/api/stackacres")).json()) as { bakery: { state: { shift: { tickets: Ticket[] } } } };
    return farm.bakery.state.shift.tickets[0];
  };

  const round = page.getByRole("dialog", { name: /^(Mix|Bake): / });
  const alert = round.getByRole("alert");
  const back = round.getByRole("button", { name: "Back to shop" });
  const flour = round.getByRole("button", { name: "Flour +1", exact: true });
  await tapSettledWorld(page, { x: 192, y: 42 });
  await flour.tap();
  await expect(alert).toHaveText(/^Time’s up, so this mix was lost\. If .+ is still waiting, start again at the prep board\.$/, { timeout: 75_000 });
  await expect(back).toBeInViewport({ ratio: 0.98 });
  await page.screenshot({ path: test.info().outputPath("expired-mix.png") });
  await back.tap();

  // Following the message works, and the bench really is empty again.
  await tapSettledWorld(page, { x: 192, y: 42 });
  await expect(round.getByText("Add the ingredients shown on the card.")).toBeVisible();
  await flour.tap();
  await round.getByRole("button", { name: "Mix this batch" }).tap();
  const line = await round.locator('[aria-current="step"] span').innerText();
  await round.getByRole("button", { name: line.split(" ")[0], exact: true }).tap();
  await round.getByRole("button", { name: "Hold to pour" }).focus();
  await page.keyboard.down("Space");
  await page.waitForTimeout(1500);
  await page.keyboard.up("Space");
  await round.getByRole("button", { name: "Work next mark" }).tap();
  await round.getByRole("button", { name: "Use this dough" }).tap();
  await round.getByRole("button", { name: "Go to oven" }).tap();
  const mixed = (await ticket()).scores.prep;
  expect(mixed).toBeGreaterThan(0);

  await expect(alert).toHaveText(/^Time’s up, so this bake was lost\. The mix is kept\. If .+ is still waiting, start again at the oven\.$/, { timeout: 75_000 });
  await expect(back).toBeInViewport({ ratio: 0.98 });
  await page.screenshot({ path: test.info().outputPath("expired-bake.png") });
  expect(await ticket()).toMatchObject({ step: "cook", scores: { prep: mixed } });
});
