import "server-only";
import type { NextRequest } from "next/server";
import { adminIdentity } from "./admin-auth";
import { getClientIp } from "./rate-limit";
import { adminClient } from "./supabase-admin";

export async function recordAdminAction(
  request: NextRequest,
  action: string,
  target: string | null = null,
  detail: Record<string, unknown> = {},
): Promise<void> {
  const actor = adminIdentity(request);
  if (actor) detail = { ...detail, actor: actor.name, role: actor.role };
  const ip = getClientIp(request);
  console.info("admin.audit", { action, target, detail, ip });

  const supabase = adminClient();
  if (!supabase) return;
  const { error } = await supabase.from("admin_audit_log").insert({
    action,
    target,
    detail,
    ip,
  });
  if (error) {
    console.error("admin.audit_write_failed", { action, target, message: error.message });
  }
}
