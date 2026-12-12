import "server-only";
import type { NextRequest } from "next/server";
import { getClientIp } from "./rate-limit";
import { adminClient } from "./supabase-admin";

/**
 * Writes one row to admin_audit_log for an admin action or sign-in attempt.
 *
 * Call it after the action succeeds, with the profile it touched as `target`.
 * A failed write is logged and swallowed: an audit hiccup must not stop the
 * admin from banning someone mid-incident. The structured console line is the
 * second copy, so Vercel's logs still hold the trail if the table write fails.
 */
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
