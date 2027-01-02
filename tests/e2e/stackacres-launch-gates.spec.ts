import { expect, test, type Browser, type BrowserContext } from "./fixtures";
import { farmFixture, grantAccess, setGold, unlockAdmin } from "./farm";

interface Farm {
  profile: { goldBalance: number };
  units: { id: string; stock: string }[];
  farmBoard: {
    lines: {
      code: string;
      label: string;
      goldReward: number;
      complete: boolean;
      claimed: boolean;
      claimable: boolean;
    }[];
  };
}

async function newFarmer(browser: Browser, options: { admitted: boolean; gold?: number }) {
  const context = await browser.newContext();
  const { profile } = (await (await context.request.post("/api/profile")).json()) as {
    profile: { id: string; goldBalance: number };
  };
  await unlockAdmin(context.request);
  if (options.admitted) {
    await grantAccess(context.request, profile.id);
  }
  const gold = options.gold ?? 400_000;
  if (gold !== profile.goldBalance) {
    await setGold(context.request, profile, gold);
  }
  return { context, id: profile.id };
}

const act = (context: BrowserContext, data: Record<string, unknown>) => context.request.post("/api/stackacres/actions", { data });

async function must(context: BrowserContext, data: Record<string, unknown>) {
  const response = await act(context, data);
  expect(response.ok(), `${String(data.action)} -> ${response.status()} ${await response.text()}`).toBe(true);
  return response;
}

async function read(context: BrowserContext): Promise<Farm> {
  const response = await context.request.get("/api/stackacres");
  expect(response.ok(), `read -> ${response.status()}`).toBe(true);
  return (await response.json()) as Farm;
}

test("a profile without access is turned away, and so is one whose access is taken back", async ({ browser }) => {
  const { context, id } = await newFarmer(browser, { admitted: false });
  try {
    expect((await context.request.post("/api/admin/stackacres-launch", { data: { free: true } })).status()).toBe(410);
    expect((await context.request.get("/api/stackacres")).status()).toBe(401);
    expect((await act(context, { action: "buy-stock", stock: "pig" })).status()).toBe(401);
    await grantAccess(context.request, id);
    await must(context, { action: "buy-stock", stock: "pig" });
    const revoked = await context.request.post("/api/admin/stackacres-access", { data: { profileId: id, allowed: false, expected: "approved" } });
    expect(revoked.ok()).toBe(true);
    expect((await context.request.get("/api/stackacres")).status()).toBe(401);
    expect((await act(context, { action: "buy-stock", stock: "pig" })).status()).toBe(401);
  } finally {
    await context.close();
  }
});

test("a purchase the purse cannot cover is refused and leaves no animal behind", async ({ browser }) => {
  const { context } = await newFarmer(browser, { admitted: true, gold: 10 });
  try {
    const before = await read(context);
    const refused = await act(context, { action: "buy-stock", stock: "cattle" });
    expect(refused.ok()).toBe(false);
    expect(((await refused.json()) as { error?: string }).error).toBeTruthy();

    const after = await read(context);
    expect(after.profile.goldBalance).toBe(before.profile.goldBalance);
    expect(after.units.filter((unit) => unit.stock === "cattle")).toHaveLength(0);
  } finally {
    await context.close();
  }
});

test("an animal is tended once a day and the tend costs nothing", async ({ browser }) => {
  const { context } = await newFarmer(browser, { admitted: true });
  try {
    await must(context, { action: "buy-stock", stock: "cattle" });
    const bought = await read(context);
    const cow = bought.units.find((unit) => unit.stock === "cattle")!;

    await must(context, { action: "care", unitId: cow.id });
    const again = await act(context, { action: "care", unitId: cow.id });
    expect(again.status(), "a second tend the same day is refused").toBe(409);
    expect((await read(context)).profile.goldBalance, "tending moves no Gold").toBe(bought.profile.goldBalance);

    await must(context, { action: "buy-stock", stock: "cattle" });
    const second = (await read(context)).units.find((unit) => unit.stock === "cattle" && unit.id !== cow.id)!;
    const taps = await Promise.all([
      act(context, { action: "care", unitId: second.id }),
      act(context, { action: "care", unitId: second.id }),
    ]);
    expect(taps.filter((tap) => tap.ok())).toHaveLength(1);
  } finally {
    await context.close();
  }
});

test("a Farm Board line pays only when it is done, and only once", async ({ browser }) => {
  const { context } = await newFarmer(browser, { admitted: true });
  try {
    await farmFixture(context, "chop-board");
    const farm = await read(context);
    const code = "easy_chop_3";
    const line = farm.farmBoard.lines.find((candidate) => candidate.code === code)!;
    expect(line).toBeDefined();
    expect((await act(context, { action: "claim-farm-board", code })).ok()).toBe(false);
    expect((await read(context)).profile.goldBalance).toBe(farm.profile.goldBalance);
    expect((await act(context, { action: "claim-farm-board", code: "not_a_real_line" })).ok()).toBe(false);
    for (let swing = 0; swing < 3; swing += 1) {
      await must(context, { action: "chop-tree", nodeId: "homestead-1" });
    }
    const done = await read(context);
    expect(done.farmBoard.lines.find((candidate) => candidate.code === code)!.claimable).toBe(true);
    const taps = await Promise.all([
      act(context, { action: "claim-farm-board", code }),
      act(context, { action: "claim-farm-board", code }),
    ]);
    expect(taps.filter((tap) => tap.ok())).toHaveLength(1);
    const paid = await read(context);
    expect(paid.profile.goldBalance - done.profile.goldBalance).toBe(line.goldReward);
    expect(paid.farmBoard.lines.find((candidate) => candidate.code === code)!.claimed).toBe(true);
    expect((await act(context, { action: "claim-farm-board", code })).ok()).toBe(false);
    expect((await read(context)).profile.goldBalance).toBe(paid.profile.goldBalance);
  } finally {
    await context.close();
  }
});

test("the title is public, Play requires sign-in, and the lobby tile is locked", async ({ page }) => {
  await page.route("**/api/stackacres-beta-spots", (route) => route.fulfill({ json: { filled: 1 } }));
  await page.goto("/");
  await page.getByRole("button", { name: "Play as guest" }).click();
  const tile = page.locator(".hub-tile-stackacres:visible, .mshell-play-acres:visible");
  await expect(tile).toHaveAttribute("data-locked", "true");
  await expect(tile).toContainText("Beta testers only");
  await expect(tile).toContainText("1/15");
  await expect(tile).toHaveCSS("background-image", /homestead-shore\.webp/);
  await expect(tile.getByRole("img", { name: "StackAcres" })).toHaveAttribute("src", "/brand/stackacres/wordmark.png");
  await page.goto("/games/stackacres");
  await expect(page.locator(".sa-beta-spots")).toContainText("1/15");
  await page.getByRole("button", { name: "Play", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Sign up or sign in" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Choose a farm" })).toHaveCount(0);
  expect((await page.request.get("/api/stackacres/save-slots")).status()).toBe(401);
  expect((await page.request.post("/api/stripe/stackacres")).status()).toBe(403);
});

test("a request needs admin approval and can be declined, approved and revoked", async ({ page, browser }) => {
  const { profile } = await (await page.request.post("/api/profile")).json();
  await unlockAdmin(page.request);
  await farmFixture(page.context(), "beta-account");
  await page.request.delete("/api/admin/session");
  await page.goto("/games/stackacres");
  await page.getByRole("button", { name: "Play", exact: true }).click();
  await page.getByRole("button", { name: "Request access" }).click();
  await expect(page.getByText(/waiting for approval/)).toBeVisible();
  expect((await page.request.get("/api/stackacres/save-slots")).status()).toBe(401);
  expect((await page.request.post("/api/admin/stackacres-access", {
    data: { profileId: profile.id, allowed: true, expected: "pending" },
  })).status()).toBe(404);

  const admin = await browser.newContext();
  try {
    await unlockAdmin(admin.request);
    const dashboard = await admin.newPage();
    await dashboard.goto("/admin");
    const row = dashboard.locator(".admin-beta-request").filter({ hasText: profile.id });
    const headline = dashboard.locator("#launch-heading");
    const startCount = (await page.request.get("/api/stackacres-beta-spots").then(res => res.json())).filled;
    await expect(headline).toContainText(`${startCount}/15 spots filled`);
    await row.getByRole("button", { name: "Decline" }).click();
    await expect(row).toHaveCount(0);
    await page.getByRole("button", { name: "Check again" }).click();
    await expect(page.getByText(/hasn’t been approved/)).toBeVisible();
    await dashboard.getByRole("searchbox").fill(profile.id);
    await dashboard.getByRole("button", { name: "Approve beta access" }).click();
    await expect(dashboard.getByRole("button", { name: "Revoke beta access" })).toBeVisible();
    await expect(headline).toContainText(`${startCount + 1}/15 spots filled`);
    await page.reload();
    await page.getByRole("button", { name: "Play", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Choose a farm" })).toBeVisible();
    await dashboard.getByRole("button", { name: "Revoke beta access" }).click();
    await expect(dashboard.getByRole("button", { name: "Approve beta access" })).toBeVisible();
    await expect(headline).toContainText(`${startCount}/15 spots filled`);
    expect((await page.request.get("/api/stackacres/save-slots")).status()).toBe(401);
  } finally {
    await admin.close();
  }
});

test("an approved tester waiting at the title gets saves automatically", async ({ page, browser }) => {
  const { profile } = await (await page.request.post("/api/profile")).json();
  await unlockAdmin(page.request);
  await farmFixture(page.context(), "beta-account");
  await page.request.delete("/api/admin/session");
  await page.goto("/games/stackacres?beta=1");
  await page.getByRole("button", { name: "Request access" }).click();
  await expect(page.getByText(/waiting for approval/)).toBeVisible();
  const admin = await browser.newContext();
  try {
    await unlockAdmin(admin.request);
    const dashboard = await admin.newPage();
    await dashboard.goto("/admin");
    const row = dashboard.locator(".admin-beta-request").filter({ hasText: profile.id });
    await row.getByRole("button", { name: "Approve" }).click();
    await expect(row).toHaveCount(0);
    await page.bringToFront();
    await expect(page.getByRole("heading", { name: "Choose a farm" })).toBeVisible({ timeout: 25_000 });
  } finally {
    await admin.close();
  }
});
