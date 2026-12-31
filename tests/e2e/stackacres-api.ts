import { expect, test, type BrowserContext } from "./fixtures";
import { STACKACRES_DAY_MS } from "../../lib/stackacres/clock";
import type { StackAcresMachineSnapshot } from "../../lib/stackacres/machines";

export const WHEAT_RIPENS_MS = 5 * STACKACRES_DAY_MS;

export interface Farm {
  profile: { goldBalance: number };
  inventory: Record<string, number>;
  machines: StackAcresMachineSnapshot[];
  contract: { id: string; item: string; quantity: number; goldReward: number; status: string } | null;
  units: { id: string; stock: string }[];
}

export const act = (context: BrowserContext, data: Record<string, unknown>) => context.request.post("/api/stackacres/actions", { data });

export async function must(context: BrowserContext, data: Record<string, unknown>) {
  const response = await act(context, data);
  expect(response.ok(), `${String(data.action)} -> ${response.status()} ${await response.text()}`).toBe(true);
  return response;
}

export async function read(context: BrowserContext): Promise<Farm> {
  const response = await context.request.get("/api/stackacres");
  expect(response.ok()).toBe(true);
  return (await response.json()) as Farm;
}

export async function grant(context: BrowserContext, profileId: string, item: string, delta: number) {
  const response = await context.request.post("/api/admin/stackacres-items", { data: { profileId, item, delta } });
  expect(response.ok(), `grant ${item} -> ${response.status()} ${await response.text()}`).toBe(true);
}

export async function enableClock(context: BrowserContext) {
  const adminCookies = (await context.cookies()).filter((cookie) => cookie.path === "/api/admin");
  await context.addCookies(adminCookies.map((cookie) => ({ ...cookie, path: "/api/dev" })));
  const status = await context.request.get("/api/dev/chrono-delorean");
  test.skip(!status.ok(), "Start the server with CHRONO_DELOREAN_MODE=1 to move its clock");
}

export const advance = (context: BrowserContext, ms: number) =>
  context.request.post("/api/dev/chrono-delorean", { data: { op: "advance", deltaMs: ms } });
