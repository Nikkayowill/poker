import { NextRequest } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";

const insert = vi.fn();
const from = vi.fn(() => ({ insert }));
let client: { from: typeof from } | null = { from };

vi.mock("./supabase-admin", () => ({ adminClient: () => client }));

import { recordAdminAction } from "./admin-audit";

function request() {
  return new NextRequest("https://stackchips.test/api/admin/ban", {
    method: "POST",
    headers: { "x-vercel-forwarded-for": "203.0.113.9" },
  });
}

afterEach(() => {
  vi.restoreAllMocks();
  insert.mockReset();
  from.mockClear();
  client = { from };
});

describe("recordAdminAction", () => {
  it("writes the action, target, detail and caller address", async () => {
    vi.spyOn(console, "info").mockImplementation(() => undefined);
    insert.mockResolvedValue({ error: null });

    await recordAdminAction(request(), "gold.adjust", "profile-1", { delta: 500 });

    expect(from).toHaveBeenCalledWith("admin_audit_log");
    expect(insert).toHaveBeenCalledWith({
      action: "gold.adjust",
      target: "profile-1",
      detail: { delta: 500 },
      ip: "203.0.113.9",
    });
  });

  it("logs a failed write instead of throwing, so the admin action still completes", async () => {
    vi.spyOn(console, "info").mockImplementation(() => undefined);
    const logged = vi.spyOn(console, "error").mockImplementation(() => undefined);
    insert.mockResolvedValue({ error: { message: "table missing" } });

    await expect(recordAdminAction(request(), "profile.ban", "profile-2")).resolves.toBeUndefined();

    expect(logged).toHaveBeenCalledWith(
      "admin.audit_write_failed",
      expect.objectContaining({ action: "profile.ban", target: "profile-2" }),
    );
  });

  it("still leaves the console line when there is no database", async () => {
    const info = vi.spyOn(console, "info").mockImplementation(() => undefined);
    client = null;

    await recordAdminAction(request(), "admin.login");

    expect(info).toHaveBeenCalledWith("admin.audit", expect.objectContaining({ action: "admin.login" }));
    expect(insert).not.toHaveBeenCalled();
  });
});
