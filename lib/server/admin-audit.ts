import "server-only";
import type { NextRequest } from "next/server";
import { getClientIp } from "./rate-limit";
import { adminClient } from "./supabase-admin";

export async function recordAdminAction(
  request: NextRequest,
  action: string,
  target: string | null = null,
  detail: Record<string, unknown> = {},
): Promise<void> {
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
