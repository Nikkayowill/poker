import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { getUser } = vi.hoisted(() => ({ getUser: vi.fn(async () => ({ data: {}, error: null })) }));

vi.mock("@supabase/ssr", () => ({
  createServerClient: vi.fn(() => ({ auth: { getUser } })),
}));

import { proxy } from "../../proxy";

describe("proxy security and API fast path", () => {
  beforeEach(() => {
    getUser.mockClear();
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://project.supabase.co");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "public-key");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("does no remote auth work and forbids caching for gameplay APIs", async () => {
    const response = await proxy(new NextRequest("https://www.stackchips.app/api/games/id"));

    expect(getUser).not.toHaveBeenCalled();
    expect(response.headers.get("cache-control")).toBe("private, no-store");
  });

  it("lets the farm's own address sign a player out here, and nothing else", async () => {
    const post = (path: string, origin: string) => proxy(new NextRequest(`https://www.stackchips.app${path}`, {
      method: "POST",
      headers: { origin, "sec-fetch-site": "same-site" },
    }));

    expect((await post("/api/site-link/signout", "https://farm.stackchips.app")).status).toBe(200);
    expect((await post("/api/site-link/signout", "https://evil.stackchips.app")).status).toBe(403);
    expect((await post("/api/site-link", "https://farm.stackchips.app")).status).toBe(403);
    expect((await post("/api/auth/signout", "https://farm.stackchips.app")).status).toBe(403);
  });

  it("rejects cross-site API mutations before remote auth work", async () => {
    const response = await proxy(new NextRequest("https://www.stackchips.app/api/games", {
      method: "POST",
      headers: { origin: "https://attacker.example" },
    }));

    expect(response.status).toBe(403);
    expect(getUser).not.toHaveBeenCalled();
  });

  it("refuses oversized API bodies before any route runs", async () => {
    const response = await proxy(new NextRequest("https://www.stackchips.app/api/games", {
      method: "POST",
      headers: { origin: "https://www.stackchips.app", "content-length": String(10 * 1024 * 1024) },
    }));

    expect(response.status).toBe(413);
  });

  it("gives the avatar upload room for a 2 MiB image", async () => {
    const response = await proxy(new NextRequest("https://www.stackchips.app/api/profile/avatar", {
      method: "POST",
      headers: { origin: "https://www.stackchips.app", "content-length": String(2 * 1024 * 1024) },
    }));

    expect(response.status).not.toBe(413);
  });

  it("answers the unused Vercel alias without loading a page or the session", async () => {
    const response = await proxy(new NextRequest("http://localhost/", {
      headers: { host: "poker-navy-six.vercel.app" },
    }));

    expect(await response.text()).toBe("ok");
    expect(getUser).not.toHaveBeenCalled();
  });

  it("continues refreshing Supabase auth on rendered pages", async () => {
    await proxy(new NextRequest("https://www.stackchips.app/profile"));

    expect(getUser).toHaveBeenCalledOnce();
  });
});
