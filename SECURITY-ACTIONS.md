# Production security actions for the owner

Audit date: 2026-08-09

Everything in this file requires production-account access or a business-risk
decision. Code changes and local developer work are intentionally omitted.

## Bill protection (added 2026-09-18)

Code-side rate limits run inside the function, so a request that gets a 429
has already been billed. Only these dashboard settings put a ceiling on spend.

- [ ] **Vercel Spend Management:** set a monthly budget and turn on "pause
  production deployment" when it's hit. This is the one setting that makes a
  surprise bill impossible rather than unlikely.
- [ ] **Vercel Firewall rate-limit rule on `/api/*`:** these block at the edge
  before an invocation is billed. The per-route numbers further down are a
  good start. Keep Attack Challenge Mode handy for an active flood.
- [ ] **Upstash:** confirm `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN`
  exist in Vercel Production (`vercel env ls production`). The marketplace
  integration may name them `KV_REST_API_*` instead, which the app doesn't
  read. Without them the limiter is per-instance and resets on cold start.
- [ ] **`SESSION_SECRET`:** confirm it is set in Vercel production (32+ random
  bytes). Without it any made-up UUID cookie is accepted, and a few GET routes
  create a profile row for it.
- [ ] **Supabase:** keep the spend cap on (Billing, Cost Control) and set
  usage alerts.
- [ ] **Sentry:** turn on Spike Protection and a per-DSN rate limit. The DSN
  is public by design, so anyone can send events against the quota.
- [ ] **Stripe:** Radar on, and alerts for disputes and failed webhooks.
- [ ] **MFA** on Vercel, Supabase, Stripe, Sentry and GitHub.

## Required before calling production hardened

- [ ] **Deploy this security changeset and apply migration
  `20260809044511_harden_public_function_privileges.sql`.** Confirm the
  production migration ledger includes every repository migration, especially
  friends/table invites, Gold RPCs, arcade rounds, rewarded grants,
  progression, and this privilege migration. The new migration removes public
  schema creation and ambient RPC execution; it protects nothing until it is
  applied to the live database.

- [ ] **Run Supabase's Security and Performance Advisors after the migration.**
  Resolve every high/critical finding, then run both advisors again. Confirm
  that browser roles can select only the intentionally public leaderboard and
  game-invalidation data, cannot execute server RPCs, and cannot read session
  tokens, private game state, cards, payments, wallets, friends, or invites.

- [ ] **Configure distributed rate limits in Vercel WAF.** Keep these at the
  edge so abusive traffic is rejected before a function starts and normal
  gameplay gets no database-limiter latency. Start with:

  - `/api/admin/session`: 8 requests per IP per 15 minutes
  - `/api/stripe/checkout-session`: 5 requests per IP per minute
  - Gold claims, friend requests, and table invites: 10 requests per IP per
    minute
  - `/api/games/*/actions`: approximately 240 requests per IP per minute, with
    monitoring before lowering it

  Vercel overwrites its forwarding headers at the edge, so use Vercel's client
  IP/rate-limit fields rather than defining a rule around a custom header.
  Verify one limit from two simultaneous regions/instances.

- [ ] **Rotate `ADMIN_SECRET` in Vercel immediately after deployment.** Use at
  least 32 random bytes, redeploy, and sign in again through the admin session
  screen. Ordinary admin routes no longer accept the raw secret; rotation also
  invalidates every previously issued signed admin cookie.

- [ ] **Turn on two-step admin sign-in.** In Twilio, create a Verify service
  with SMS on and code length 6, and limit its SMS countries to your own. Add
  `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_VERIFY_SERVICE_SID` and
  `ADMIN_PHONE` to Vercel's production environment in one go, then redeploy.
  Existing admin sessions end. Check that `/admin` asks for a code. If you lose
  the phone, change `ADMIN_PHONE` in Vercel and redeploy.

- [ ] **Verify production secrets and webhook configuration.** Ensure
  `SUPABASE_SERVICE_ROLE_KEY`, Stripe secret/webhook keys, `ADMIN_SECRET`,
  and `CRON_SECRET` exist only in encrypted production
  environment settings—not preview builds, client-visible variables, logs, or
  team chat. In Stripe, confirm the live webhook points to
  `/api/stripe/webhook` and is subscribed only to the checkout events the app
  handles. Rotate any value whose handling history is uncertain.

## Production verification

- [ ] **Run an external post-deploy security smoke test.** Verify all of the
  following against `https://stackchips.app`:

  - another player cannot see hole cards, private state, hand history, wallet,
    friends, or invites
  - anonymous Data API clients cannot invoke Gold/game/admin RPCs
  - foreign-origin POST requests receive `403`
  - admin routes reject `x-admin-secret` and accept only the signed admin
    session cookie
  - gameplay/auth/admin responses are `private, no-store`
  - production session cookies use the `__Host-` prefix with `Secure`,
    `HttpOnly`, `SameSite=Lax`, `Path=/`, and no `Domain`
  - CSP, HSTS, frame denial, MIME-sniffing denial, COOP, and Permissions Policy
    headers are present

- [ ] **Enable alerts for abuse and money-path failures.** Alert on spikes in
  401/403/429/5xx responses, failed admin unlocks, Stripe signature failures,
  duplicate/failed fulfillment, abnormal Gold adjustments, and Supabase
  advisor regressions. Restrict Vercel, Supabase, Stripe, and Sentry team access
  to people who need it and require MFA for those accounts.

## Owner risk decision

- [x] **CSP keeps `'unsafe-inline'` in script-src (accepted 2026-09-18).**
  Nonces would force every page to render per request instead of being served
  from the CDN. Mitigations: React escapes all output, the only
  `dangerouslySetInnerHTML` is static structured data, and `script-src-attr 'none'` blocks inline event
  handlers like `onerror=`. Scanners will keep flagging this.

- [x] **Rewarded-ad supply-chain risk (closed 2026-12-11).** The ad integration
  is gone from the code and the CSP names no ad origins. Nothing to approve.

## 2026-12-11 audit follow-ups

Code-side fixes from this audit are on `fix/security-audit-hardening`. These
need the owner:

- [ ] **Rotate `ADMIN_SECRET`.** The copy in a local `.env.local` was 12
  characters. Use `openssl rand -hex 32` in Vercel, redeploy, sign in again.
- [ ] **Use restricted Stripe keys locally.** `.env.local` held a live secret
  key, the webhook secret and Supabase and Vercel tokens. Keep live keys out of
  local files, delete the unused OpenAI, OpenRouter and Groq keys, and rotate
  anything that has left the machine.
- [ ] **Confirm in Vercel Production:** `SESSION_SECRET`, `CRON_SECRET`, and the
  two Upstash variables are set. Without `SESSION_SECRET` any made-up UUID
  cookie is accepted; without Upstash the rate limits are per instance.
- [ ] **Supabase Auth (free on every plan):** turn on email confirmation and
  CAPTCHA protection so sign-ups can't skip the Turnstile widget.
- [ ] **Stripe webhook events:** the live endpoint must include
  `charge.refunded`, `charge.dispute.created` and `charge.dispute.closed`. Gold
  purchases are now taken back on a refund or lost dispute, not just StackAcres.
- [ ] **Read `admin_audit_log` now and then.** Every admin action and sign-in
  attempt lands there. The app can add rows but not change or delete them.
