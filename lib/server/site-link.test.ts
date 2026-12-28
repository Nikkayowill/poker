import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GET, POST } from "@/app/api/site-link/route";
import { POST as SIGN_OUT } from "@/app/api/site-link/signout/route";
import { STACKACRES_SITE_ORIGIN as FARM, STACKCHIPS_ORIGIN as WWW } from "@/lib/stackacres/site";
import { ensureProfile, linkProfileToUser } from "./profile-store";
import { openSiteTicket, sealSiteTicket } from "./site-link";

vi.mock("@/lib/supabase/server", () => ({ createServerSupabase: async () => null }));

const call = (origin: string, path: string, { from, token, body }: { from?: string; token?: string; body?: object } = {}) =>
  new NextRequest(`${origin}${path}`, {
    method: body || path.endsWith("signout") ? "POST" : "GET",
    headers: {
      host: new URL(origin).host,
      ...(from ? { origin: from } : {}),
      ...(token ? { cookie: `river_session=${token}` } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });

async function player(): Promise<string> {
  const token = crypto.randomUUID();
  await ensureProfile(token);
  return token;
}

const ticketFor = async (token?: string) =>
  ((await (await GET(call(WWW, "/api/site-link", { from: FARM, token }))).json()) as { ticket: string | null }).ticket;

beforeEach(() => vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", ""));
afterEach(() => vi.unstubAllEnvs());

describe("a site ticket", () => {
  const ticket = { token: crypto.randomUUID(), persistent: true, audience: FARM };

  it("opens once sealed, and hides the session from page script", () => {
    const sealed = sealSiteTicket(ticket);
    expect(sealed).not.toContain(ticket.token);
    expect(Buffer.from(sealed, "base64url").toString("latin1")).not.toContain(ticket.token);
    expect(openSiteTicket(sealed, FARM)).toEqual(ticket);
  });

  it("refuses another address, an old ticket, and one that was changed or cut", () => {
    const now = Date.now();
    const sealed = sealSiteTicket(ticket, now);
    expect(openSiteTicket(sealed, WWW, now)).toBeNull();
    expect(openSiteTicket(sealed, FARM, now + 60_001)).toBeNull();
    const changed = Buffer.from(sealed, "base64url");
    changed[changed.length - 1] ^= 1;
    expect(openSiteTicket(changed.toString("base64url"), FARM, now)).toBeNull();
    expect(openSiteTicket(sealed.slice(0, 20), FARM, now)).toBeNull();
    expect(openSiteTicket("", FARM, now)).toBeNull();
  });

  it("needs the same secret", () => {
    vi.stubEnv("SESSION_SECRET", "one");
    const sealed = sealSiteTicket(ticket);
    vi.stubEnv("SESSION_SECRET", "two");
    expect(openSiteTicket(sealed, FARM)).toBeNull();
  });
});

describe("carrying a player to the farm's own address", () => {
  it("lands on the same player", async () => {
    const token = await player();
    const ticket = await ticketFor(token);
    const claimed = await POST(call(FARM, "/api/site-link", { from: FARM, body: { ticket } }));
    expect(await claimed.json()).toEqual({ linked: true });
    expect(claimed.cookies.get("river_session")).toMatchObject({ value: token, httpOnly: true });
    expect(claimed.cookies.get("river_session")?.domain).toBeUndefined();
  });

  it("answers null, and makes nobody, when no one is playing", async () => {
    expect(await ticketFor()).toBeNull();
    expect(await ticketFor(crypto.randomUUID())).toBeNull();
  });

  it("never replaces a player who is already there", async () => {
    const ticket = await ticketFor(await player());
    const claimed = await POST(call(FARM, "/api/site-link", { from: FARM, token: await player(), body: { ticket } }));
    expect(await claimed.json()).toEqual({ linked: false });
    expect(claimed.cookies.get("river_session")).toBeUndefined();
  });

  it("gives a ticket to the farm's address alone", async () => {
    const token = await player();
    for (const from of [undefined, WWW, "https://stackchips.app", "https://evil.example", "null"]) {
      const response = await GET(call(WWW, "/api/site-link", { from, token }));
      expect(response.status, String(from)).toBe(403);
      expect(response.headers.get("access-control-allow-origin")).toBeNull();
    }
    const allowed = await GET(call(WWW, "/api/site-link", { from: FARM, token }));
    expect(allowed.headers.get("access-control-allow-origin")).toBe(FARM);
    expect(allowed.headers.get("access-control-allow-credentials")).toBe("true");
  });
});

describe("signing out at the other address", () => {
  it("clears an account and leaves a guest, whose farm only this cookie holds", async () => {
    const guest = await player();
    const kept = await SIGN_OUT(call(WWW, "/api/site-link/signout", { from: FARM, token: guest }));
    expect(await kept.json()).toEqual({ signedOut: false });
    expect(kept.cookies.get("river_session")).toBeUndefined();

    const account = await player();
    await linkProfileToUser(account, crypto.randomUUID());
    const cleared = await SIGN_OUT(call(WWW, "/api/site-link/signout", { from: FARM, token: account }));
    expect(await cleared.json()).toEqual({ signedOut: true });
    expect(cleared.cookies.get("river_session")?.maxAge).toBe(0);
  });

  it("listens to no other site", async () => {
    const refused = await SIGN_OUT(call(WWW, "/api/site-link/signout", { from: "https://evil.example", token: await player() }));
    expect(refused.status).toBe(403);
  });
});
