import { NextRequest } from "next/server";
import { beforeEach, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ verifyOtp: vi.fn(), exchange: vi.fn(), link: vi.fn() }));
vi.mock("@/lib/supabase/server", () => ({
  createServerSupabase: async () => ({
    auth: { verifyOtp: mocks.verifyOtp, exchangeCodeForSession: mocks.exchange },
  }),
}));
vi.mock("@/lib/server/link-account", () => ({ linkAuthenticatedUser: mocks.link }));
vi.mock("@/lib/server/rate-limit", () => ({ enforceRateLimit: async () => null }));

import { POST } from "@/app/api/auth/recovery-link/route";
import { GET } from "@/app/auth/reset-password/callback/route";

const SESSION = "11111111-1111-4111-8111-111111111111";

function open(body: unknown = { tokenHash: "pkce_abc" }) {
  return POST(new NextRequest("https://example.org/api/auth/recovery-link", {
    method: "POST", body: JSON.stringify(body),
  }));
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => {});
  mocks.verifyOtp.mockResolvedValue({ data: { session: { user: { id: "caller" } } }, error: null });
  mocks.link.mockResolvedValue({ token: SESSION });
});

it("signs in with the emailed token and hands this browser the account's session", async () => {
  const response = await open();
  expect(response.status).toBe(200);
  expect(mocks.verifyOtp).toHaveBeenCalledWith({ type: "recovery", token_hash: "pkce_abc" });
  expect(response.cookies.get("river_session")?.value).toContain(SESSION);
});

it("links nothing when the token is used up", async () => {
  mocks.verifyOtp.mockResolvedValue({ data: { session: null }, error: { code: "otp_expired" } });
  expect((await open()).status).toBe(400);
  expect(mocks.link).not.toHaveBeenCalled();
});

it("needs a token", async () => {
  expect((await open({})).status).toBe(400);
  expect(mocks.verifyOtp).not.toHaveBeenCalled();
});

it("passes the emailed token to the password page without using it", async () => {
  const response = await GET(new NextRequest(
    "https://example.org/auth/reset-password/callback?token_hash=pkce_abc&type=recovery",
  ));
  expect(response.headers.get("location")).toBe("https://example.org/auth/reset-password?token_hash=pkce_abc");
  expect(mocks.verifyOtp).not.toHaveBeenCalled();
  expect(mocks.exchange).not.toHaveBeenCalled();
});
