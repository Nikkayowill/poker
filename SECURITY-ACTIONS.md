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
- [x] **Upstash and `SESSION_SECRET`** are set in Vercel Production
  (checked 2026-12-28).
- [ ] **Supabase:** keep the spend cap on (Billing, Cost Control) and set
  usage alerts.
- [ ] **Sentry:** turn on Spike Protection and a per-DSN rate limit. The DSN
  is public by design, so anyone can send events against the quota.
- [ ] **Stripe:** Radar on, and alerts for disputes and failed webhooks.
- [ ] **MFA** on Vercel, Supabase, Stripe, Sentry and GitHub.

## Required before calling production hardened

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
- [ ] **Supabase Auth (free on every plan):** turn on email confirmation and
  CAPTCHA protection so sign-ups can't skip the Turnstile widget. Both were off on
  2026-12-28. Set `NEXT_PUBLIC_TURNSTILE_SITE_KEY` in Vercel first, or sign-ins
  will fail.
- [ ] **Stripe webhook events:** the live endpoint must include
  `charge.refunded`, `charge.dispute.created` and `charge.dispute.closed`. Gold
  purchases are now taken back on a refund or lost dispute, not just StackAcres.
- [ ] **Read `admin_audit_log` now and then.** Every admin action and sign-in
  attempt lands there. The app can add rows but not change or delete them.

## 2026-12-29 OWASP audit follow-ups

Two-step sign-in and leaked-password checks in Supabase are left out: they are not available on the free plan in use.

- [ ] **Set up custom SMTP in Supabase, then turn on "Confirm email".** The project uses Supabase's built-in mailer,
  limited to 2 emails an hour. Until "Confirm email" is on, anyone can register someone else's address with a
  password they choose. If the real owner later signs in with Google, Supabase can join both to one account, and the
  stranger's password still opens it. Set up SMTP first, or new players will wait for an email that never comes.
- [ ] **Take `http://localhost:3000/auth/callback` out of the production redirect list** (Authentication, URL
  Configuration), unless local sign-in against production is needed.
- [ ] **Realtime channels accept messages from anyone who knows a table's id.** The channels carry no cards or
  Gold, but a player could fake emoji reactions or make an opponent's screen refetch until it is rate limited. The
  fix is private channels with a receive-only policy, tried on a separate project first.
- [ ] **Turn on "Secure password change" in Supabase** (Authentication, Email). It is free. Without it, someone with a
  stolen sign-in can change the password directly through Supabase, which skips our own route.

### Decisions for the owner

- [ ] **Solo wagers have no ceiling, and a script can win them.** Sequence Recall shows the answer on screen, so a
  test script turned 10,000 Gold into 70,858,800 in 8 runs. Lights Out, Quick Math, Sudoku, Nonogram and Minesweeper
  look scriptable too. Capping the wager, or a player's solo winnings per day, would stop it. Harder puzzles would not.
- [ ] **Cribbage: two friends can deny a third player a win.** When any player quits, the table ends and stakes go back,
  so one of them can quit just before the third wins. The game could instead play on with the quitter's seat automated.
- [ ] **Liar's Dice: free re-rolls.** The challenger sees their dice, and never moving refunds both stakes. Making them
  forfeit instead would also punish someone who missed that their challenge was accepted.
- [ ] **Trivia and Word Race: an absent challenger can lose** when a challenge is accepted minutes later. A ready check
  would fix this and the dice.

### Known and accepted for now

- A banned player can still collect a timed solo run that was already open.
- A fishing script can pick the best of a few bites. Energy and the daily farm limit cap the gain.
- StackDead: someone with a room code can answer a guest before the host does. No Gold is involved.
