import Link from "next/link";
import { BrowserOnly } from "@/components/shell/browser-only";
import { BACKSTOP_COOLDOWN_MS, BACKSTOP_GRANT } from "@/lib/profile/backstop";

const FAQ: Array<{ q: string; a: React.ReactNode }> = [
  {
    q: "Can I keep my guest progress?",
    a: (
      <>
        Create an account from the browser where you play before clearing site data or changing devices.
        Your guest profile is on the server, but its cookie is how we recognise you.
        Signing in to an existing profile opens its saves and Gold. It does not merge your guest farm.
        If StackAcres warns that the account already has a player, choose Keep the guest farm to stay with it.
        StackDead records and medals stay in the original browser.
      </>
    ),
  },
  {
    q: "How do I get back into my account?",
    a: (
      <>
        Use the same sign-in method and email you used to register. For a forgotten password, open
        sign-in in a browser and request a reset. Changing your password signs out your other devices.
        <BrowserOnly>
          {" "}If you use Google, sign in here first, then <Link href="/auth/reset-password">set an app password</Link>{" "}
          to use the same email in the mobile app.
        </BrowserOnly>
      </>
    ),
  },
  {
    q: "How do I join the StackAcres private beta?",
    a: (
      <>
        Open <Link href="/games/stackacres">StackAcres</Link> and select Play. Sign in or create
        an account, confirm your email if prompted, then select Request access. Send the Player ID
        on the waiting screen privately to the game owner so they can match your request.
        Once approved, the waiting screen opens your saves automatically. You can also come back
        later and select Play with the same account. Sharing the link doesn’t give anyone access.
      </>
    ),
  },
  {
    q: "Where is my StackAcres farm?",
    a: (
      <>
        Open <Link href="/games/stackacres">StackAcres</Link> on the original account, select Play and
        check each slot under Choose a farm. Each slot has its own progress. If a farm is missing,
        keep the saves intact and tell support the farm name, slot and when you last played.
        If you already paid, contact us before making a second purchase.
      </>
    ),
  },
  {
    q: "Can I remove one farm and keep my account?",
    a: "Yes. On Choose a farm, select Delete beside the correct save and confirm Delete farm. This permanently erases that farm’s land, animals, items and progress. Your other farms and StackChips account stay.",
  },
  {
    q: "Can I get a StackAcres refund?",
    a: (
      <>
        Request a full refund within 14 days of purchase if you have played for under 2 hours.
        The <Link href="/legal/stackacres-refunds">StackAcres Refund Policy</Link> explains what to
        send and how to report a game that does not work.
      </>
    ),
  },
  {
    q: "Who am I playing against?",
    a: (
      <>
        Guest poker uses computer opponents. Regular tables can mix people and software.
        Computer opponents follow the same betting rules and cannot see your cards. Sign in to play
        people for Gold. Heads-Up, Sit &amp; Go, Cribbage and duels use human opponents.
        See <Link href="/how-to-play">How to Play</Link> for rules and hand rankings.
      </>
    ),
  },
  {
    q: "What if I run out of Gold?",
    a: (
      <>
        Claim daily Gold from the lobby or complete <Link href="/challenges">Challenges</Link>.
        If you have less than the cheapest table buy-in, you can claim a recovery top-up of{" "}
        {BACKSTOP_GRANT.toLocaleString("en-CA")} Gold up to once every {BACKSTOP_COOLDOWN_MS / 3_600_000} hours.
        Check <Link href="/rewards">Rewards</Link> for eligibility. Gold has no cash value and cannot be
        withdrawn. See the <Link href="/legal/gold-disclosure">Gold Purchase Disclosure</Link> for billing issues.
      </>
    ),
  },
  {
    q: "How do I cancel monthly support?",
    a: (
      <>
        On the web, use the profile you paid with and open{" "}
        <BrowserOnly fallback="Support StackChips"><Link href="/store">Support StackChips</Link></BrowserOnly>.{" "}
        Choose Manage membership and finish cancelling in Stripe. If the button is missing, contact us.
        A one-time contribution does not renew. Neither option adds Gold or unlocks a game.
        Read the <Link href="/legal/support">support payment terms</Link>.
      </>
    ),
  },
  {
    q: "How do I stop notifications?",
    a: "Switch off Notifications in the player menu on each device, or block notifications for the site in your browser settings.",
  },
  {
    q: "How do I access my data or close my account?",
    a: (
      <>
        Email us to request a copy or correction, or sign in to <Link href="/legal/delete-account">request account deletion</Link>.
        Deletion covers all farm saves and does not cancel monthly support. The{" "}
        <Link href="/legal/privacy">Privacy Policy</Link> explains cookies, public profiles and retained records.
      </>
    ),
  },
];

export function HelpPage() {
  return (
    <main className="legal-page">
      <header className="legal-page-header">
        <div>
          <p className="legal-page-kicker">StackChips · Help</p>
          <h1>Player support</h1>
        </div>
        <Link className="legal-page-back" href="/">Back to StackChips</Link>
      </header>

      <article className="legal-page-document">
        <p>
          Email <a href="mailto:support@stackchips.app">support@stackchips.app</a> with your profile name,
          game, device and what happened. For billing issues, include the payment date. Never send a
          password, sign-in code or card number.
        </p>
        <dl className="info-faq-list">
          {FAQ.map(({ q, a }) => (
            <div className="info-faq-item" key={q}>
              <dt>{q}</dt>
              <dd>{a}</dd>
            </div>
          ))}
        </dl>
        <Link href="/legal">All policies and disclosures</Link>
      </article>
    </main>
  );
}
