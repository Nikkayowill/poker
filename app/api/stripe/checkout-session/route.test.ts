import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ buildCheckoutSession: vi.fn(), pendingAcceptances: vi.fn() }));

vi.mock("@/lib/server/stripe", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/server/stripe")>()),
  stripeClient: () => ({}),
  resolveGoldTier: async () => ({ key: "starter", goldAmount: 20_000, priceId: "price_starter" }),
  buildCheckoutSession: (...args: unknown[]) => mocks.buildCheckoutSession(...args),
}));
vi.mock("@/lib/server/legal-store", () => ({ pendingAcceptances: mocks.pendingAcceptances }));
vi.mock("@/lib/server/stripe-store", () => ({ latestStripeSubscription: async () => null }));
vi.mock("@/lib/server/profile-store", () => ({ ensureProfile: async () => ({ id: "buyer" }) }));
vi.mock("@/lib/server/session", () => ({ readSessionToken: () => "token" }));
vi.mock("@/lib/server/rate-limit", () => ({ enforceRateLimit: async () => null }));

import { POST } from "./route";

const buy = (body: unknown) =>
  POST(new NextRequest("https://stackchips.test/api/stripe/checkout-session", { method: "POST", body: JSON.stringify(body) }));

beforeEach(() => {
  vi.resetAllMocks();
  mocks.pendingAcceptances.mockResolvedValue([]);
  mocks.buildCheckoutSession.mockResolvedValue({ url: "https://checkout.stripe.test/s" });
});

describe("POST /api/stripe/checkout-session", () => {
  it("takes the price and the Gold from the server, whatever the browser sends", async () => {
    const response = await buy({ tierKey: "starter", goldAmount: 9_999_999, priceId: "price_mine", profileId: "someone-else" });
    expect(await response.json()).toEqual({ url: "https://checkout.stripe.test/s" });
    expect(mocks.buildCheckoutSession.mock.calls[0][1]).toMatchObject({
      priceId: "price_starter",
      profileId: "buyer",
      billingAddressCollection: "required",
      metadata: { kind: "gold_purchase", tier_key: "starter", profile_id: "buyer", gold_amount: "20000" },
    });
  });

  it("does not open a checkout until the terms are accepted", async () => {
    mocks.pendingAcceptances.mockResolvedValue(["gold_disclosure"]);
    const response = await buy({ tierKey: "starter" });
    expect(response.status).toBe(412);
    expect(await response.json()).toMatchObject({ pendingAcceptances: ["gold_disclosure"] });
    expect(mocks.buildCheckoutSession).not.toHaveBeenCalled();
  });

  it("refuses a support tier that does not exist", async () => {
    expect((await buy({ tierKey: "nope", billing: "monthly" })).status).toBe(400);
    expect(mocks.buildCheckoutSession).not.toHaveBeenCalled();
  });
});
