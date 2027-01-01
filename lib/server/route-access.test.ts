import { randomUUID } from "node:crypto";
import { readdirSync } from "node:fs";
import path from "node:path";
import { NextRequest } from "next/server";
import { afterAll, describe, expect, it, vi } from "vitest";

/** Calls every route as a stranger. route-guards.test.ts reads the source; this checks what the route really answers. */
const API = path.join(process.cwd(), "app/api");
const METHODS = ["GET", "POST", "PUT", "PATCH", "DELETE"] as const;
type Handler = (request: NextRequest, context: { params: Promise<Record<string, string>> }) => Promise<Response>;

const files = readdirSync(API, { recursive: true, encoding: "utf8" })
  .filter((file) => path.basename(file) === "route.ts")
  .map((file) => path.dirname(file).split(path.sep).join("/"));

async function callAsStranger(route: string, method: string, handler: Handler) {
  const request = new NextRequest(`https://stackchips.test/api/${route}`, {
    method,
    ...(method === "GET" ? {} : { headers: { "content-type": "application/json" }, body: "{}" }),
  });
  return handler(request, { params: Promise.resolve({ id: randomUUID(), game: "checkers" }) });
}

async function handlersOf(route: string): Promise<[string, Handler][]> {
  const routeModule = (await import(path.join(API, route, "route.ts"))) as Record<string, Handler | undefined>;
  return METHODS.flatMap((method) => {
    const handler = routeModule[method];
    return handler ? [[method, handler] as [string, Handler]] : [];
  });
}

/** These answer someone with no session on purpose: they start a guest, or end a session. */
const OPEN = ["arcade/connections", "arcade/word-stack", "auth/signout", "games", "games/quick-play", "profile"];

vi.stubEnv("ADMIN_SECRET", "a-real-secret-for-this-test");
afterAll(() => vi.unstubAllEnvs());

describe("a stranger", () => {
  const admin = files.filter((route) => route.startsWith("admin/") && route !== "admin/session");

  it.each(admin)("gets a 404 from /api/%s", async (route) => {
    const handlers = await handlersOf(route);
    expect(handlers.length).toBeGreaterThan(0);
    for (const [method, handler] of handlers) {
      expect(`${method} ${(await callAsStranger(route, method, handler)).status}`).toBe(`${method} 404`);
    }
  });

  it.each(files.filter((route) => !route.startsWith("admin/") && !route.startsWith("dev/") && !OPEN.includes(route)))(
    "changes nothing through /api/%s",
    async (route) => {
      for (const [method, handler] of await handlersOf(route)) {
        if (method === "GET") continue;
        const { status } = await callAsStranger(route, method, handler);
        expect.soft(`${method} ${status}`).toMatch(/ (4\d\d|503)$/);
      }
    },
  );

  it.each(OPEN)("can start from /api/%s", async (route) => {
    const post = (await handlersOf(route)).find(([method]) => method === "POST")![1];
    expect((await callAsStranger(route, "POST", post)).status).toBe(200);
  });
});
