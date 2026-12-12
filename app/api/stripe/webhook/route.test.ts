import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const constructEvent = vi.fn();
const sessionsList = vi.fn();

vi.mock("@/lib/server/stripe", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/server/stripe")>();
  const client = {
    webhooks: { constructEvent: (...args: unknown[]) => constructEvent(...args) },
    checkout: { sessions: { list: (...args: unknown[]) => sessionsList(...args) } },
  };
  return {
    ...actual,
    stripeWebhookSecret: () => "whsec_live_test",
    stripeTestWebhookSecret: () => null,
    stripeClient: () => client,
    stripeTestClient: () => null,
  };
});

const store = vi.hoisted(() => ({
  fulfillStripePayment: vi.fn(),
  restoreStackAcresPurchase: vi.fn(),
  restoreStripeGoldPayment: vi.fn(),
  reverseStripeGoldPayment: vi.fn(),
  revokeStackAcresPurchase: vi.fn(),
  syncSubscriptionState: vi.fn(),
}));
vi.mock("@/lib/server/stripe-store", () => store);

import { POST } from "./route";

function webhookRequest() {
  return new NextRequest("https://stackchips.test/api/stripe/webhook", {
    method: "POST",
    headers: { "stripe-signature": "t=1,v1=abc", "content-type": "application/json" },
    body: "{}",
  });
}

function live(type: string, object: Record<string, unknown>) {
  constructEvent.mockReturnValue({ type, livemode: true, created: 1_800_000_000, data: { object } });
}

beforeEach(() => {
  vi.clearAllMocks();
  store.revokeStackAcresPurchase.mockResolvedValue(null);
  store.reverseStripeGoldPayment.mockResolvedValue(500_000);
  store.restoreStripeGoldPayment.mockResolvedValue(500_000);
  sessionsList.mockResolvedValue({ data: [{ id: "cs_live_gold", metadata: { kind: "gold_purchase" } }] });
});

describe("POST /api/stripe/webhook gold reversal", () => {
  it("takes the Gold back when a Gold purchase is fully refunded", async () => {
    live("charge.refunded", { refunded: true, payment_intent: "pi_1" });

    const response = await POST(webhookRequest());

    expect(response.status).toBe(200);
    expect(sessionsList).toHaveBeenCalledWith({ payment_intent: "pi_1", limit: 1 });
    expect(store.reverseStripeGoldPayment).toHaveBeenCalledWith("cs_live_gold", "refunded");
  });

  it("leaves Gold alone on a partial refund", async () => {
    live("charge.refunded", { refunded: false, payment_intent: "pi_1" });

    await POST(webhookRequest());

    expect(store.reverseStripeGoldPayment).not.toHaveBeenCalled();
  });

  it("takes the Gold back when a dispute opens", async () => {
    live("charge.dispute.created", { payment_intent: "pi_2" });

    await POST(webhookRequest());

    expect(store.reverseStripeGoldPayment).toHaveBeenCalledWith("cs_live_gold", "disputed");
  });

  it("gives the Gold back when a dispute is won", async () => {
    live("charge.dispute.closed", { payment_intent: "pi_2", status: "won" });

    await POST(webhookRequest());

    expect(store.restoreStripeGoldPayment).toHaveBeenCalledWith("cs_live_gold");
  });

  it("keeps the Gold taken when a dispute is lost", async () => {
    live("charge.dispute.closed", { payment_intent: "pi_2", status: "lost" });

    await POST(webhookRequest());

    expect(store.restoreStripeGoldPayment).not.toHaveBeenCalled();
  });

  it("does nothing for a refunded payment that was not a Gold purchase", async () => {
    sessionsList.mockResolvedValue({ data: [{ id: "cs_live_other", metadata: { kind: "support_one_time" } }] });
    live("charge.refunded", { refunded: true, payment_intent: "pi_3" });

    await POST(webhookRequest());

    expect(store.reverseStripeGoldPayment).not.toHaveBeenCalled();
  });

  it("does not hand the internal reason back to the caller when processing fails", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    store.reverseStripeGoldPayment.mockRejectedValue(new Error('relation "stripe_payments" does not exist'));
    live("charge.refunded", { refunded: true, payment_intent: "pi_1" });

    const response = await POST(webhookRequest());

    expect(response.status).toBe(400);
    expect(JSON.stringify(await response.json())).not.toContain("stripe_payments");
  });
});
