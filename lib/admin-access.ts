export type AdminRole = "owner" | "admin" | "moderator";
export const ADMIN_IDLE_SECONDS = 15 * 60;
export const confirmationPaths = ["/api/admin/delete-profile", "/api/admin/gold/unlimited", "/api/admin/gold/adjust"] as const;
