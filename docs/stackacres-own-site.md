# StackAcres at its own address

StackAcres opens as its own site at `farm.stackchips.app`. It is the same app, server and database as StackChips, so
a player has the same farm, account and Gold at both addresses.

Merging the code changes nothing players can see. The site exists once its address is added in Vercel.

## Change the name or the logo

Both settings are at the top of `lib/stackacres/site.ts`.

| Setting | Now | To change it |
|---|---|---|
| `FARM_HOST` | `farm.stackchips.app` | Put another name in front of `stackchips.app`. Use the same name in every step below |
| `LOGO` | `"hay"`, the proposed hay bales | `"chips"` brings back the farm's current logo in the browser tab, home screen icon and link preview |

`NEXT_PUBLIC_STACKACRES_SITE_HOST` in Vercel also overrides the address, after a redeploy.

## Switch it on

Do these in order. Each one is safe on its own. Step 4 is the one that makes the site public.

1. **Merge the pull request** and wait for Vercel to finish deploying. Open `www.stackchips.app/games/stackacres` and
   check that your farm still opens.
2. **Supabase**, so Google and email links can come back to the new address. Open the project, then
   Authentication > URL Configuration > Redirect URLs. Choose Add URL, enter `https://farm.stackchips.app/auth/**` and
   save. Leave Site URL as it is.
3. **Cloudflare**, so the bot check appears in the sign-in form. Open Turnstile, choose the StackChips widget, then
   Settings > Hostname Management. If the list has `stackchips.app`, subdomains are covered and there is nothing to do.
   If it only has `www.stackchips.app`, add `farm.stackchips.app`.
4. **Vercel**, to open the address. Open the `poker` project, then Settings > Domains > Add. Enter
   `farm.stackchips.app`, connect it to Production, and don't set a redirect.
5. **DNS**, only if Vercel shows the address as not configured. Add the record Vercel shows, exactly as shown, wherever
   `stackchips.app` is managed. Vercel then sets up the secure connection by itself.
6. **Check it.** In a browser where you already play, open `farm.stackchips.app`. Your farm should be there without
   signing in. Then use a private window: sign in with Google, sign in with email, and sign out.
7. **Search**, when you want Google to list it. In Google Search Console, add `farm.stackchips.app` as a property and
   submit `sitemap.xml`.

To switch it off, remove the domain in Vercel. The farm keeps working at its old address and no save is touched.

## How it works

- `next.config.ts` reads the address rules in `lib/stackacres/site.ts`. At the farm's address, `/` is the farm, every
  StackChips page opens on `www.stackchips.app`, and `robots.txt`, `sitemap.xml`, the manifest, favicon and iOS
  launch pictures are the farm's own. Other addresses never match the rules.
- The page is still `app/(lobby)/games/stackacres/page.tsx`. It picks the farm's title, description and preview by
  host. The page inside StackChips stays out of search, as before.
- The session cookie is `__Host-`, so it belongs to one address. On a first visit the farm asks
  `www.stackchips.app/api/site-link` for a ticket: encrypted, good for 60 seconds, readable only by the farm's address.
  The farm's server opens it and sets the same session. A player who is already there is never replaced.
- If StackChips can't be asked, the page says so and offers to try again, instead of quietly starting a new farm.
- Signing out at one address signs an account out at both. A guest at the other address is kept, because that cookie
  is the only thing holding their farm.

## What does not carry over

- Things a browser keeps for one address: Jonah's notebook and best fishing trips, which tips were seen, what
  neighbours remember of a chat, and sound settings. Farms, animals, items, Gold and accounts are on the server.
- A farm already added to a home screen keeps opening the old address.
- A guest who starts at the farm's address isn't known on `www.stackchips.app` until they follow a link from the
  farm's Lounge or sign in at both.
- The password reset page and the emails Supabase sends still say StackChips.
