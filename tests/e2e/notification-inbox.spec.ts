import { randomUUID } from "crypto";
import { expect, test, type Page } from "./fixtures";

const REQUESTER = "11111111-1111-1111-1111-111111111111";
const REQUEST_ID = "22222222-2222-2222-2222-222222222222";

const NOTIFICATIONS = {
  notifications: [
    {
      id: "notification-1",
      kind: "friend_request_received",
      payload: { fromProfileId: REQUESTER, fromDisplayName: "chipslinger" },
      createdAt: new Date(Date.now() - 120_000).toISOString(),
      readAt: null,
    },
  ],
  unreadCount: 1,
};

const PENDING_REQUEST = {
  id: REQUEST_ID,
  profileId: REQUESTER,
  displayName: "chipslinger",
  initials: "CH",
  avatarUrl: null,
  avatarPreset: "emerald",
  accent: "#7fd9a8",
  createdAt: new Date(Date.now() - 120_000).toISOString(),
};

interface Stubs {
  responded: { action: string } | null;
}

async function stubSocialApis(page: Page): Promise<Stubs> {
  const stubs: Stubs = { responded: null };
  let incoming = [PENDING_REQUEST];

  await page.route((url) => url.pathname === "/api/hub", (route) => {
    const include = new URL(route.request().url()).searchParams.get("include") ?? "";
    const payload: Record<string, unknown> = {};
    for (const section of include.split(",").filter(Boolean)) {
      if (section === "notifications") payload.notifications = NOTIFICATIONS;
      if (section === "invites") payload.invites = { invites: [], ttlMs: 300_000 };
      if (section === "headsUp") payload.headsUp = { invites: [] };
      if (section === "missions") payload.missions = { daily: [], weekly: [] };
      if (section === "achievements") payload.achievements = { achievements: [] };
    }
    return route.fulfill({ json: payload });
  });
  await page.route((url) => url.pathname === "/api/notifications/read-all", (route) => route.fulfill({ json: {} }));
  await page.route((url) => url.pathname === "/api/friends", (route) => route.fulfill({
    json: { friends: [], incoming, outgoing: [], recentOpponents: [] },
  }));
  await page.route(
    (url) => url.pathname === `/api/friends/requests/${REQUEST_ID}`,
    async (route) => {
      stubs.responded = JSON.parse(route.request().postData() ?? "{}");
      incoming = [];
      await route.fulfill({ json: { status: "accepted" } });
    },
  );
  return stubs;
}

async function enterLobby(page: Page, baseURL: string, path = "/") {
  await page.context().addCookies([{ name: "river_session", value: randomUUID(), url: baseURL }]);
  await page.goto(path);
  await page.getByRole("button", { name: "Play as guest" }).click();
  await expect(page.locator(".notification-bell-trigger")).toBeVisible();
}

test("a friend request is accepted from the notification inbox", async ({ page, baseURL }) => {
  const stubs = await stubSocialApis(page);
  await enterLobby(page, baseURL!);

  await page.locator(".notification-bell-trigger").click();
  const row = page.locator(".notification-row").filter({ hasText: "chipslinger" });
  await expect(row).toContainText("sent you a friend request");

  await row.locator(".notification-row-accept").click();
  await expect(row.locator(".notification-row-status")).toContainText("now friends");
  expect(stubs.responded).toEqual({ action: "accept" });

  await expect(row.locator(".notification-row-accept")).toHaveCount(0);
  await expect(row.locator(".notification-row-decline")).toHaveCount(0);
});

test("tapping the push opens the inbox on a cold start", async ({ page, baseURL }) => {
  await stubSocialApis(page);
  await enterLobby(page, baseURL!, "/?notifications=1");

  await expect(page.locator(".notification-bell-panel")).toBeVisible();
  await expect(page.locator(".notification-row-accept")).toBeVisible();
  await expect(page).toHaveURL(/\/$/);
});
