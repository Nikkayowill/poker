import { expect, test } from "./fixtures";

const INVITE_ID = "11111111-1111-4111-8111-111111111111";

test("a table invite shows over the lobby and Join opens the table", async ({ page }) => {
  // An account needs Supabase, so only the account flag and the invite itself are stood in for.
  await page.route("**/api/profile", async (route) => {
    const response = await route.fetch();
    const body = await response.json();
    if (body.profile) body.profile.isRegistered = true;
    await route.fulfill({ response, json: body });
  });
  let open = true;
  await page.route("**/api/hub?*", async (route) => {
    const response = await route.fetch();
    if (!new URL(route.request().url()).searchParams.get("include")!.includes("invites")) {
      await route.fulfill({ response });
      return;
    }
    const invites = open
      ? [{
        id: INVITE_ID,
        profileId: "22222222-2222-4222-8222-222222222222",
        displayName: "Jasmine",
        initials: "JA",
        avatarUrl: null,
        avatarPreset: "ace",
        accent: "#e7c66a",
        gameId: "33333333-3333-4333-8333-333333333333",
        smallBlind: 5,
        bigBlind: 10,
        createdAt: new Date().toISOString(),
        expiresAt: new Date(Date.now() + 280_000).toISOString(),
      }]
      : [];
    await route.fulfill({ response, json: { ...(await response.json()), invites: { invites, ttlMs: 300_000 } } });
  });
  const answers: unknown[] = [];
  await page.route(`**/api/invites/${INVITE_ID}`, async (route) => {
    answers.push(route.request().postDataJSON());
    open = false;
    const created = await page.request.post("/api/games", {
      data: { name: "Me", isPrivate: true, tier: "1k", buyIn: 1000 },
    });
    await route.fulfill({ json: { status: "accepted", ...(await created.json()) } });
  });

  await page.goto("/");
  await page.getByRole("button", { name: /Enter StackChips|Play as guest/ }).click();

  const banner = page.locator(".invite-banner");
  await expect(banner).toContainText("Jasmine invited you to a table");
  await expect(banner).toContainText("1,000 Gold to sit down");
  const join = banner.getByRole("button", { name: "Join" });
  // The round icon-button style once won over this one and stacked the label under its icon.
  const box = (await join.boundingBox())!;
  expect(box.width).toBeGreaterThan(box.height * 1.5);

  await join.click();
  await expect(page).toHaveURL(/\?table=/);
  await expect(page.locator(".action-bar")).toBeVisible({ timeout: 30_000 });
  await expect(banner).toHaveCount(0);
  expect(answers).toEqual([{ action: "accept" }]);
});
