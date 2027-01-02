import { randomUUID } from "crypto";
import { NextRequest } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";

const ADMIN_SECRET = "route-test-admin-secret";

interface LoadedRoute {
  GET: (request: NextRequest) => Promise<Response>;
  POST: (request: NextRequest) => Promise<Response>;
  createAdminSessionToken: () => Promise<string>;
  ensureProfile: (token: string) => Promise<{ id: string }>;
}

async function loadRoute(env: { nodeEnv?: string; mode?: string; adminSecret?: string }): Promise<LoadedRoute> {
  vi.resetModules();
  vi.stubEnv("NODE_ENV", env.nodeEnv ?? "test");
  if (env.mode === undefined) {
    delete process.env.CHRONO_DELOREAN_MODE;
  } else {
    vi.stubEnv("CHRONO_DELOREAN_MODE", env.mode);
  }
  if (env.adminSecret === undefined) {
    delete process.env.ADMIN_SECRET;
  } else {
    vi.stubEnv("ADMIN_SECRET", env.adminSecret);
  }
  const route = await import("./route");
  const { createAdminSessionToken } = await import("@/lib/server/admin-auth");
  const { ensureProfile } = await import("@/lib/server/profile-store");
  return { GET: route.GET, POST: route.POST, createAdminSessionToken, ensureProfile };
}

function request(
  method: "GET" | "POST",
  cookies: Record<string, string>,
  body?: unknown,
): NextRequest {
  const cookieHeader = Object.entries(cookies)
    .map(([key, value]) => `${key}=${value}`)
    .join("; ");
  return new NextRequest("https://stackchips.test/api/dev/chrono-delorean", {
    method,
    headers: {
      "content-type": "application/json",
      origin: "https://stackchips.test",
      ...(cookieHeader ? { cookie: cookieHeader } : {}),
    },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
}

afterEach(() => {
  vi.unstubAllEnvs();
  delete process.env.CHRONO_DELOREAN_MODE;
  delete process.env.ADMIN_SECRET;
});

describe("gate 1: CHRONO_DELOREAN_ENABLED", () => {
  it("404s with no cookies at all when the env flag is unset -- cheapest possible refusal", async () => {
    const { GET } = await loadRoute({ nodeEnv: "development" });
    const response = await GET(request("GET", {}));
    expect(response.status).toBe(404);
  });

  it("404s even carrying a valid admin cookie when NODE_ENV=production", async () => {
    const enabled = await loadRoute({ nodeEnv: "development", mode: "1", adminSecret: ADMIN_SECRET });
    const adminToken = await enabled.createAdminSessionToken();

    const prod = await loadRoute({ nodeEnv: "production", mode: "1", adminSecret: ADMIN_SECRET });
    const response = await prod.GET(
      request("GET", { river_room_admin_session: adminToken, river_session: randomUUID() }),
    );
    expect(response.status).toBe(404);
  });
});

describe("gate 2: isAdminAuthorized", () => {
  it("404s a real player session with no admin cookie", async () => {
    const { GET, ensureProfile } = await loadRoute({
      nodeEnv: "development",
      mode: "1",
      adminSecret: ADMIN_SECRET,
    });
    const token = randomUUID();
    await ensureProfile(token);
    const response = await GET(request("GET", { river_session: token }));
    expect(response.status).toBe(404);
  });

  it("404s a garbage admin cookie", async () => {
    const { GET } = await loadRoute({ nodeEnv: "development", mode: "1", adminSecret: ADMIN_SECRET });
    const response = await GET(
      request("GET", { river_room_admin_session: "not-a-real-token", river_session: randomUUID() }),
    );
    expect(response.status).toBe(404);
  });
});

describe("gate 3: a real player session", () => {
  it("400s a valid admin cookie with no player session cookie", async () => {
    const { GET, createAdminSessionToken } = await loadRoute({
      nodeEnv: "development",
      mode: "1",
      adminSecret: ADMIN_SECRET,
    });
    const adminToken = await createAdminSessionToken();
    const response = await GET(request("GET", { river_room_admin_session: adminToken }));
    expect(response.status).toBe(400);
  });
});

describe("with every gate satisfied", () => {
  async function setUp() {
    const loaded = await loadRoute({ nodeEnv: "development", mode: "1", adminSecret: ADMIN_SECRET });
    const adminToken = await loaded.createAdminSessionToken();
    const playerToken = randomUUID();
    await loaded.ensureProfile(playerToken);
    const cookies = { river_room_admin_session: adminToken, river_session: playerToken };
    return { ...loaded, cookies };
  }

  it("GET answers enabled:true with offsetMs 0 for a farm never shifted before", async () => {
    const { GET, cookies } = await setUp();
    const response = await GET(request("GET", cookies));
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body).toMatchObject({ enabled: true, offsetMs: 0 });
    expect(body.realNowIso).toBe(body.simulatedNowIso);
  });

  it("rejects a malformed body with 400 rather than a 500", async () => {
    const { POST, cookies } = await setUp();
    const response = await POST(request("POST", cookies, { op: "advance", deltaMs: 0 }));
    expect(response.status).toBe(400);
  });

  it("rejects an out-of-range set with 400, carrying the friendly range message", async () => {
    const { POST, cookies } = await setUp();
    const tooFar = 366 * 24 * 60 * 60 * 1000;
    const response = await POST(request("POST", cookies, { op: "set", offsetMs: tooFar }));
    expect(response.status).toBe(400);
    expect((await response.json()).error).toMatch(/365 days/);
  });

  it("scopes the offset to the caller's own session -- two different tokens never see each other's shift", async () => {
    const loaded = await loadRoute({ nodeEnv: "development", mode: "1", adminSecret: ADMIN_SECRET });
    const adminToken = await loaded.createAdminSessionToken();
    const tokenA = randomUUID();
    const tokenB = randomUUID();
    await loaded.ensureProfile(tokenA);
    await loaded.ensureProfile(tokenB);

    await loaded.POST(
      request("POST", { river_room_admin_session: adminToken, river_session: tokenA }, {
        op: "set",
        offsetMs: 5_000_000,
      }),
    );

    const statusForB = await loaded.GET(
      request("GET", { river_room_admin_session: adminToken, river_session: tokenB }),
    );
    expect((await statusForB.json()).offsetMs).toBe(0);
  });
});
