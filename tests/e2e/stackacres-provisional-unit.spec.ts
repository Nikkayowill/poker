import { expect, test, type APIRequestContext, type BrowserContext } from "./fixtures";
import { grantAccess, unlockAdmin } from "./farm";

async function admitFarmer(context: BrowserContext, admin: APIRequestContext) {
  const created = await context.request.post("/api/profile");
  expect(created.ok()).toBe(true);
  const { profile } = (await created.json()) as { profile: { id: string } };
  await grantAccess(admin, profile.id);
}

test("a provisional unit id is refused cleanly, not as a database error", async ({ browser }) => {
  const adminContext = await browser.newContext();
  const farmerContext = await browser.newContext();
  try {
    await unlockAdmin(adminContext.request);
    await admitFarmer(farmerContext, adminContext.request);

    for (const body of [
      { action: "water", unitId: "sa-optimistic-2" },
      { action: "feed", unitId: "sa-optimistic-2" },
      { action: "collect", unitIds: ["sa-optimistic-2"] },
    ]) {
      const response = await farmerContext.request.post("/api/stackacres/actions", { data: body });
      expect(response.status(), `${body.action} should be refused as a bad request`).toBe(400);
      const said = JSON.stringify(await response.json()).toLowerCase();
      expect(said).not.toContain("uuid");
      expect(said).not.toContain("could not load that unit");
    }
  } finally {
    await farmerContext.close();
    await adminContext.close();
  }
});
