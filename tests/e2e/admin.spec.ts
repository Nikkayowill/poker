import { expect, test, type BrowserContext } from "./fixtures";

test("admin uses an HttpOnly session and bulk deletes a filtered profile group", async ({ browser }) => {
  const seedContexts: BrowserContext[] = [];
  const adminContext = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  try {
    for (const name of ["Bulk E2E One", "Bulk E2E Two"]) {
      const context = await browser.newContext();
      seedContexts.push(context);
      await context.request.post("/api/profile");
      const response = await context.request.post("/api/games/quick-play", {
        data: { name, tier: "1k", buyIn: 1000 },
      });
      expect(response.ok()).toBe(true);
    }

    const page = await adminContext.newPage();
    const passkey = process.env.E2E_PASSKEY === "1";
    if (passkey) {
      const cdp = await adminContext.newCDPSession(page);
      await cdp.send("WebAuthn.enable");
      await cdp.send("WebAuthn.addVirtualAuthenticator", { options: {
        protocol: "ctap2", transport: "internal", hasResidentKey: true,
        hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true,
      } });
    }
    await page.goto("/admin");
    const keyInput = page.getByLabel("Admin key");
    await expect(keyInput).toHaveAttribute("type", "password");
    await keyInput.fill("playwright-admin-secret");
    await page.getByRole("button", { name: "Unlock" }).click();
    if (passkey) {
      await page.getByLabel("Enrollment key").fill("test-only-enrollment-key-for-playwright");
      await page.getByRole("button", { name: "Create passkey" }).click();
      await expect(page.getByText(/Passkey saved/)).toBeVisible();
      expect((await adminContext.request.get("/api/admin/profiles")).status()).toBe(404);
      await keyInput.fill("playwright-admin-secret");
      await page.getByRole("button", { name: "Unlock" }).click();
    }
    await expect(page.getByRole("heading", { name: "Players" })).toBeVisible();

    const storedSecret = await page.evaluate(() => {
      const readAll = (storage: Storage) =>
        Object.keys(storage).map((key) => `${key}=${storage.getItem(key) ?? ""}`);
      return [...readAll(window.sessionStorage), ...readAll(window.localStorage)];
    });
    expect(storedSecret.filter((entry) => entry.includes("playwright-admin-secret"))).toEqual([]);

    const adminCookie = (await adminContext.cookies()).find(
      (cookie) => cookie.name === "river_room_admin_session",
    );
    expect(adminCookie?.httpOnly).toBe(true);
    expect(adminCookie?.value).not.toContain("playwright-admin-secret");

    await page.getByLabel("Search players").fill("Bulk E2E");
    await expect(page.locator(".admin-table").last().locator("tbody tr")).toHaveCount(2);
    await page.getByRole("button", { name: "Select all 2 visible" }).click();
    await expect(page.getByText("2 selected", { exact: true })).toBeVisible();

    if (passkey) {
      const blocked = await adminContext.request.post("/api/admin/delete-profile", {
        data: { profileIds: [] }, headers: { origin: new URL(page.url()).origin },
      });
      expect(blocked.status()).toBe(403);
    }
    page.once("dialog", (dialog) => dialog.accept());
    await page.getByRole("button", { name: "Delete 2" }).click();
    await expect(page.locator(".admin-empty").last()).toContainText("No players match");
    await Promise.all([
      page.waitForResponse((r) => r.request().method() === "DELETE" && r.url().endsWith("/api/admin/session")),
      page.getByRole("button", { name: "Lock", exact: true }).click(),
    ]);
    await adminContext.addCookies([adminCookie!]);
    expect((await adminContext.request.get("/api/admin/profiles")).status()).toBe(404);
  } finally {
    await adminContext.close();
    await Promise.all(seedContexts.map((context) => context.close()));
  }
});
