import { adminAlert } from "@/lib/server/admin-alert";
import { recordAdminAction } from "@/lib/server/admin-audit";
import { revokeAllAdminSessions } from "@/lib/server/admin-auth";
import { clearedAdminSession } from "@/lib/server/admin-cookies";
import { adminRoute } from "@/lib/server/admin-route";

export const DELETE = adminRoute({
  bucket: "admin:session:revoke-all",
  perMinute: 5,
  failure: "Could not sign out all admins.",
}, async (request) => {
  await revokeAllAdminSessions();
  await recordAdminAction(request, "admin.revoke_all");
  adminAlert("revoked");
  return clearedAdminSession();
});
