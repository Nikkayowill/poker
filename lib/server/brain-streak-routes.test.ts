import { randomUUID } from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { describe, expect, it, vi } from "vitest";
import type { BrainStreakService } from "./brain-streak-service";
import { createBrainStreakActionRoute, createBrainStreakLobbyRoutes } from "./brain-streak-routes";

function fakeService() {
  const profile = { id: "p1" } as never;
  const service = {
    read: vi.fn(async () => ({ attempt: null, profile })),
    open: vi.fn(async () => ({ attempt: { version: 1 } as never, profile })),
    answer: vi.fn(async () => ({ attempt: { version: 2 } as never, profile })),
    resign: vi.fn(async () => ({ attempt: null, profile })),
    toErrorResponse: vi.fn(() => NextResponse.json({ error: "boom" }, { status: 400 })),
  } satisfies BrainStreakService;
  return service;
}

function post(path: string, body: unknown) {
  return new NextRequest(`https://stackchips.test${path}`, {
    method: "POST",
    headers: { cookie: `river_session=${randomUUID()}`, "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("streak game lobby route", () => {
  it("reads the caller's run", async () => {
    const service = fakeService();
    const { GET } = createBrainStreakLobbyRoutes("brain-test", service);

    const response = await GET(new NextRequest("https://stackchips.test/api/brain-test", { headers: { cookie: `river_session=${randomUUID()}` } }));

    expect(response.status).toBe(200);
    expect(service.read).toHaveBeenCalledOnce();
  });

  it("opens a run with the wager", async () => {
    const service = fakeService();
    const { POST } = createBrainStreakLobbyRoutes("brain-test", service);

    const response = await POST(post("/api/brain-test", { wager: 0 }));

    expect(response.status).toBe(200);
    expect(service.open).toHaveBeenCalledWith(expect.any(String), 0);
  });

  it("rejects a bad wager before the service sees it", async () => {
    const service = fakeService();
    const { POST } = createBrainStreakLobbyRoutes("brain-test", service);

    const response = await POST(post("/api/brain-test", { wager: -5 }));

    expect(response.status).toBe(400);
    expect(service.open).not.toHaveBeenCalled();
  });

  it("turns a service error into the service's own response", async () => {
    const service = fakeService();
    service.open.mockRejectedValueOnce(new Error("nope"));
    const { POST } = createBrainStreakLobbyRoutes("brain-test", service);

    const response = await POST(post("/api/brain-test", { wager: 0 }));

    expect(await response.json()).toEqual({ error: "boom" });
  });
});

describe("streak game actions route", () => {
  it("submits an answer", async () => {
    const service = fakeService();
    const { POST } = createBrainStreakActionRoute("brain-test", service);

    const response = await POST(post("/api/brain-test/actions", { action: "answer", version: 1, given: "42" }));

    expect(response.status).toBe(200);
    expect(service.answer).toHaveBeenCalledWith(expect.any(String), { version: 1, given: "42" });
  });

  it("cashes out on resign", async () => {
    const service = fakeService();
    const { POST } = createBrainStreakActionRoute("brain-test", service);

    const response = await POST(post("/api/brain-test/actions", { action: "resign" }));

    expect(response.status).toBe(200);
    expect(service.resign).toHaveBeenCalledOnce();
  });

  it("rejects a malformed body", async () => {
    const service = fakeService();
    const { POST } = createBrainStreakActionRoute("brain-test", service);

    const response = await POST(post("/api/brain-test/actions", { action: "answer", version: 0, given: "" }));

    expect(response.status).toBe(400);
    expect(service.answer).not.toHaveBeenCalled();
  });

  it("caps an answer at 200 characters unless the game asks for more", async () => {
    const long = "x".repeat(300);

    const short = fakeService();
    const capped = await createBrainStreakActionRoute("brain-test", short).POST(
      post("/api/brain-test/actions", { action: "answer", version: 1, given: long }),
    );
    expect(capped.status).toBe(400);
    expect(short.answer).not.toHaveBeenCalled();

    const roomy = fakeService();
    const allowed = await createBrainStreakActionRoute("brain-test", roomy, 4000).POST(
      post("/api/brain-test/actions", { action: "answer", version: 1, given: long }),
    );
    expect(allowed.status).toBe(200);
    expect(roomy.answer).toHaveBeenCalledOnce();
  });
});
