# StackChips admin access

## Before release

1. Protect the Vercel account with MFA and save its recovery codes offline. The project controls enrollment and recovery. Restrict access to old deployments that still accept the old password.
2. Check that the existing Upstash database has room within its free allowance. Keep eviction off and avoid flushing it. The app uses the existing `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN`. No SMS, paid identity service or hardware key is required. Redis and hosting requests count toward existing quotas.
3. Generate two independent secrets with a password manager or run `openssl rand -hex 32` twice. Save them separately. Set the first as `ADMIN_SECRET` and the second as `ADMIN_ENROLLMENT_KEY` in Vercel Production only. Never put either in chat, source control, previews or public environment variables. Keep the enrollment key configured after setup. Missing settings or unavailable storage block production access.
4. Deploy the reviewed branch. Open [the console](https://www.stackchips.app/admin) in a passkey-capable browser. Use the account **owner** and the new admin key. For first setup, enter the separate enrollment key, choose **Create passkey** and approve the device prompt. Use a passkey manager with recovery or sync if you want access from multiple devices.
5. Sign in again with the admin key and passkey. Registration alone grants no session. Test **Lock**, a new sign-in and **Lock all devices**. Check that another browser must sign in again. Check the audit log for the owner sign-in. Avoid testing deletion or Gold changes on real players.

The production origin is exactly `https://www.stackchips.app`. Each account has one registered credential, which may sync to several devices. The server stores its public key and counter. A separate random session ID goes in the HttpOnly cookie. The server expires sessions after 15 minutes idle or four hours total. Lock all devices invalidates every admin session and outstanding sign-in challenge. An already open screen may show old data until its next check or local lock.

## Recovery and access changes

- If the admin key leaks, rotate `ADMIN_SECRET` and redeploy. This ends owner sessions and retains the registered passkey. Protect old deployments too.
- If you lose the passkey, replace `ADMIN_ENROLLMENT_KEY` with a **new** independent secret and redeploy. This invalidates the old enrollment and sessions on the new deployment. Repeat setup. Never reuse a previous enrollment key, which would select its previous credential. If a device is stolen, rotate both secrets and lock all devices.
- If enrollment appears unexpectedly, stop and check Redis and recent deployments. After data loss, rotate the enrollment key before registering again. No password-only recovery exists.
- For optional alerts, enable push notifications on your own StackChips profile and set `ADMIN_ALERT_PROFILE_ID` to that profile ID. The existing VAPID configuration and a working subscription are required. Web Push is best effort. Alerts cover registration, sign-in, global revocation and five failed attempts within 15 minutes.
- Keep `ADMIN_STAFF` empty for a single owner. To add staff, set it to a JSON array in Vercel Production. Each object has a unique lowercase `name`, `role` of `moderator` or `admin`, and independently generated `secret` and `enrollmentKey` strings of at least 32 characters. Deliver credentials separately. Removing an entry or changing its role invalidates that person's sessions on redeploy. Never reuse an enrollment key for a replacement staff member.

| Role | Access |
| --- | --- |
| Moderator | View dashboard and ban or unban players. Staff responses omit player IP addresses. |
| Admin | Moderator tools plus beta decisions, waiting table cancellations, table cleanup and test push. |
| Owner | All tools including staff badge changes, test checkout, inventory changes and global sign-out. Profile deletion and Gold adjustments or unlimited Gold changes require a fresh passkey confirmation for each exact request. |

## Local checks

Use Node 22 or newer. Run `E2E_PASSKEY=1 pnpm exec playwright test tests/e2e/admin.spec.ts` for the virtual authenticator flow on localhost. The harness checks for in-memory persistence before creating or deleting test profiles. The regular game test harness uses a local password-only switch. A production build always requires passkeys. Development uses process memory and cannot enroll production devices.
