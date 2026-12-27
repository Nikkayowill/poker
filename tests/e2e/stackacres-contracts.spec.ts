import { expect, test, type APIRequestContext, type BrowserContext } from "./fixtures";
import { grantAccess, setGold, unlockAdmin } from "./farm";

async function buildMill(admin: APIRequestContext, farmer: BrowserContext, profileId: string) {
  const wood = await admin.post("/api/admin/stackacres-items", { data: { profileId, item: "wood", delta: 15 } });
  expect(wood.ok()).toBe(true);
  const placed = await farmer.request.post("/api/stackacres/actions", { data: { action: "place-machine", kind: "mill" } });
  expect(placed.ok()).toBe(true);
}

async function admitFarmer(context: BrowserContext, admin: APIRequestContext, gold: number) {
  const created = await context.request.post("/api/profile");
  expect(created.ok()).toBe(true);
  const { profile } = (await created.json()) as { profile: { id: string; goldBalance: number } };
  await grantAccess(admin, profile.id);
  await setGold(admin, profile, gold);
  return profile.id;
}

interface ContractView {
  contract: { id: string; item: string; quantity: number; status: string } | null;
}

test("an order can be passed on once a day, and the town posts another", async ({ browser }) => {
  const adminContext = await browser.newContext();
  const farmerContext = await browser.newContext();
  try {
    await unlockAdmin(adminContext.request);
    const farmerId = await admitFarmer(farmerContext, adminContext.request, 100_000);
    const api = farmerContext.request;
    await buildMill(adminContext.request, farmerContext, farmerId);

    const opened = await api.post("/api/stackacres/actions", { data: { action: "request-contract" } });
    expect(opened.ok()).toBe(true);
    const first = ((await opened.json()) as ContractView).contract;
    expect(first).not.toBeNull();

    const goldBefore = (await (await api.get("/api/profile")).json()) as { profile: { goldBalance: number } };

    const passed = await api.post("/api/stackacres/actions", { data: { action: "pass-contract" } });
    expect(passed.ok()).toBe(true);
    const second = ((await passed.json()) as ContractView).contract;
    expect(second).not.toBeNull();
    expect(second!.id).not.toBe(first!.id);
    expect(second!.status).toBe("open");

    const goldAfter = (await (await api.get("/api/profile")).json()) as { profile: { goldBalance: number } };
    expect(goldAfter.profile.goldBalance).toBe(goldBefore.profile.goldBalance);

    const again = await api.post("/api/stackacres/actions", { data: { action: "pass-contract" } });
    expect(again.status()).toBe(409);
    expect((await again.json()) as { error?: string }).toMatchObject({
      error: expect.stringContaining("already passed"),
    });

    const still = ((await (await api.get("/api/stackacres")).json()) as ContractView).contract;
    expect(still!.id).toBe(second!.id);
  } finally {
    await farmerContext.close();
    await adminContext.close();
  }
});

test("passing with an empty board is refused and spends nothing", async ({ browser }) => {
  const adminContext = await browser.newContext();
  const farmerContext = await browser.newContext();
  try {
    await unlockAdmin(adminContext.request);
    const farmerId = await admitFarmer(farmerContext, adminContext.request, 100_000);
    const api = farmerContext.request;
    await buildMill(adminContext.request, farmerContext, farmerId);

    const empty = await api.post("/api/stackacres/actions", { data: { action: "pass-contract" } });
    expect(empty.status()).toBe(409);

    expect((await api.post("/api/stackacres/actions", { data: { action: "request-contract" } })).ok()).toBe(true);
    expect((await api.post("/api/stackacres/actions", { data: { action: "pass-contract" } })).ok()).toBe(true);
  } finally {
    await farmerContext.close();
    await adminContext.close();
  }
});
