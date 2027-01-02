import "server-only";
import { afterResponse } from "./after-response";
import { sendPushToProfile } from "./push-service";
import { checkRateLimit } from "./rate-limit";

export function adminAlert(event: "failed" | "login" | "registered" | "revoked") {
  const profileId = process.env.ADMIN_ALERT_PROFILE_ID;
  if (!profileId) return;
  afterResponse("admin-alert", async () => {
    if (event === "failed") {
      const interval = 15 * 60 * 1000;
      if ((await checkRateLimit("admin:alert:failed", 4, interval)).ok) return;
      if (!(await checkRateLimit("admin:alert:sent", 1, interval)).ok) return;
    }
    const messages = {
      failed: "Repeated unsuccessful admin sign-in attempts.",
      login: "An admin signed in.",
      registered: "An admin passkey was registered.",
      revoked: "All admin sessions were revoked.",
    };
    await sendPushToProfile(profileId, { title: "StackChips security", body: messages[event], url: "/admin" });
  });
}
