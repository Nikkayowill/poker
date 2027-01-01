import { beforeEach, describe, expect, it, vi } from "vitest";

const sessionRetrieve = vi.fn();
const priceRetrieve = vi.fn();

vi.mock("stripe", () => ({
  default: class {
    checkout = { sessions: { retrieve: sessionRetrieve } };
    prices = { retrieve: priceRetrieve };
    products = { retrieve: async () => ({ active: true }) };
  },
}));

vi.stubEnv("STRIPE_SECRET_KEY", "sk_live_x");
vi.stubEnv("STRIPE_REBUY_PRICE_ID", "price_starter");

import { verifiedGoldSession } from "./stripe";

const BUYER = "11111111-1111-4111-8111-111111111111";

/** A paid Starter Pack checkout, exactly as Stripe returns it. Each test spoils one thing. */
function starterPack() {
  return {
    id: "cs_live_1",
    mode: "payment",
    livemode: true,
    currency: "usd",
    amount_total: 499,
    payment_status: "paid",
    client_reference_id: BUYER,
    metadata: { kind: "gold_purchase", tier_key: "starter", profile_id: BUYER, gold_amount: "20000" },
    line_items: { data: [{ quantity: 1, price: { id: "price_starter" } }] },
  };
}

beforeEach(() => {
  priceRetrieve.mockResolvedValue({
    id: "price_starter", livemode: true, active: true, type: "one_time", unit_amount: 499, currency: "usd", product: "prod_1",
  });
});

describe("verifiedGoldSession", () => {
  it("accepts the pack that was sold, and says how much Gold it is worth", async () => {
    sessionRetrieve.mockResolvedValue(starterPack());
    const { tier, profileId } = await verifiedGoldSession("cs_live_1", BUYER);
    expect({ gold: tier.goldAmount, profileId }).toEqual({ gold: 20_000, profileId: BUYER });
  });

  it.each<[string, (session: ReturnType<typeof starterPack>) => void]>([
    ["a lower price than the pack's", (s) => { s.amount_total = 1; }],
    ["another currency", (s) => { s.currency = "jpy"; }],
    ["a test-mode payment", (s) => { s.livemode = false; }],
    ["more Gold than the pack holds", (s) => { s.metadata.gold_amount = "500000"; }],
    ["another product's price", (s) => { s.line_items.data[0].price.id = "price_other"; }],
    ["two of the pack", (s) => { s.line_items.data[0].quantity = 2; }],
    ["a support payment", (s) => { s.metadata.kind = "support_one_time"; }],
    ["a payer who is not the profile being credited", (s) => { s.client_reference_id = "someone-else"; }],
    ["someone else's purchase", (s) => { s.metadata.profile_id = "someone-else"; s.client_reference_id = "someone-else"; }],
  ])("refuses %s", async (_, spoil) => {
    const session = starterPack();
    spoil(session);
    sessionRetrieve.mockResolvedValue(session);
    await expect(verifiedGoldSession("cs_live_1", BUYER)).rejects.toThrow("did not match");
  });

  it("refuses a pack that does not exist", async () => {
    const session = starterPack();
    session.metadata.tier_key = "free_gold";
    sessionRetrieve.mockResolvedValue(session);
    await expect(verifiedGoldSession("cs_live_1", BUYER)).rejects.toThrow("does not exist");
  });
});
