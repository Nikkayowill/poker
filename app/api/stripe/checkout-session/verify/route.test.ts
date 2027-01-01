import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const stripe = vi.hoisted(() => ({
  retrieve: vi.fn(),
  verifiedGoldSession: vi.fn(),
  enforceGoldBillingRestriction: vi.fn(),
}));
const store = vi.hoisted(() => ({ fulfillStripePayment: vi.fn(), syncSubscriptionState: vi.fn() }));

vi.mock("@/lib/server/stripe", () => {
  const client = () => ({ checkout: { sessions: { retrieve: stripe.retrieve } } });
  return {
    stripeClient: client,
    stripeTestClient: client,
    isTestPurchaseAllowed: () => false,
    verifiedGoldSession: stripe.verifiedGoldSession,
    verifiedSupportSession: vi.fn(),
    enforceGoldBillingRestriction: stripe.enforceGoldBillingRestriction,
  };
});
vi.mock("@/lib/server/stripe-store", () => store);
vi.mock("@/lib/server/stripe-stackacres", () => ({ settleStackAcresSession: vi.fn() }));
vi.mock("@/lib/server/profile-store", () => ({ ensureProfile: async () => ({ id: "buyer" }) }));
vi.mock("@/lib/server/session", () => ({ readSessionToken: () => "token" }));
vi.mock("@/lib/server/rate-limit", () => ({ enforceRateLimit: async () => null }));

import { GET } from "./route";

const verify = (sessionId: string) =>
  GET(new NextRequest(`https://stackchips.test/api/stripe/checkout-session/verify?session_id=${sessionId}`));

const goldSession = (paymentStatus: string) => ({
  session: { id: "cs_live_123456", payment_status: paymentStatus },
  tier: { key: "starter", goldAmount: 20_000 },
  profileId: "buyer",
});

beforeEach(() => {
  vi.resetAllMocks();
  stripe.retrieve.mockResolvedValue({ mode: "payment", metadata: { kind: "gold_purchase" } });
  stripe.enforceGoldBillingRestriction.mockResolvedValue(false);
});

describe("GET /api/stripe/checkout-session/verify", () => {
  it("credits a paid Gold pack to the player who bought it", async () => {
    stripe.verifiedGoldSession.mockResolvedValue(goldSession("paid"));
    expect(await (await verify("cs_live_123456")).json()).toMatchObject({ paid: true });
    expect(stripe.verifiedGoldSession).toHaveBeenCalledWith("cs_live_123456", "buyer", "live");
    expect(store.fulfillStripePayment).toHaveBeenCalledExactlyOnceWith("cs_live_123456", "buyer", 20_000, {
      kind: "gold_purchase", tierKey: "starter", livemode: true,
    });
  });

  it("credits nothing until it is paid", async () => {
    stripe.verifiedGoldSession.mockResolvedValue(goldSession("unpaid"));
    expect(await (await verify("cs_live_123456")).json()).toMatchObject({ paid: false });
    expect(store.fulfillStripePayment).not.toHaveBeenCalled();
  });

  it("credits nothing when the payment does not match the pack", async () => {
    stripe.verifiedGoldSession.mockRejectedValue(new Error("Stripe payment details did not match the requested Gold pack."));
    expect((await verify("cs_live_123456")).status).toBe(400);
    expect(store.fulfillStripePayment).not.toHaveBeenCalled();
  });

  it("credits nothing where Gold may not be sold", async () => {
    stripe.verifiedGoldSession.mockResolvedValue(goldSession("paid"));
    stripe.enforceGoldBillingRestriction.mockResolvedValue(true);
    expect((await verify("cs_live_123456")).status).toBe(403);
    expect(store.fulfillStripePayment).not.toHaveBeenCalled();
  });

  it("refuses a test-mode session from an ordinary player", async () => {
    expect((await verify("cs_test_123456")).status).toBe(403);
    expect(stripe.retrieve).not.toHaveBeenCalled();
  });

  it("does not touch someone else's membership", async () => {
    stripe.retrieve.mockResolvedValue({ mode: "subscription", metadata: { profile_id: "someone-else" }, subscription: "sub_1" });
    expect((await verify("cs_live_123456")).status).toBe(403);
    expect(store.syncSubscriptionState).not.toHaveBeenCalled();
  });
});
