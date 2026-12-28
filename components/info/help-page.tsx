import { BrowserOnly } from "@/components/shell/browser-only";
import Link from "next/link";
import { RAKE_CAP_BB, RAKE_MIN_POT_BB, RAKE_PERCENT } from "@/lib/game/rake";

const FAQ: Array<{ q: string; a: React.ReactNode }> = [
  {
    q: "What is Gold, and can I cash it out?",
    a: "Gold is StackChips' in-app currency. It has no cash value: no hand you play and no amount of Gold you hold can be exchanged for real money, cryptocurrency, or any other prize.",
  },
  {
    q: "I'm out of Gold. How do I get more?",
    a: (
      <>
        A few ways, all reachable from the lobby: daily and weekly{" "}
        <Link href="/challenges">Challenges</Link> credit Gold automatically on
        completion, the player menu offers a daily Gold grant (bigger the more
        days in a row you claim it), and if your balance drops below the
        cheapest table&rsquo;s buy-in the lobby offers a one-time recovery top-up.
      </>
    ),
  },
  {
    q: "Are the other seats at my table real people?",
    a: "Not necessarily — any seat that isn't held by another player is filled by a computer-controlled opponent, following the same rules and betting limits as everyone else, with no view of your cards and no advantage.",
  },
  {
    q: "Why did I win less than the pot?",
    a: `At a cash table the house keeps ${RAKE_PERCENT}% of a pot that sees a flop, up to ${RAKE_CAP_BB} big blinds, and nothing from a pot under ${RAKE_MIN_POT_BB} big blinds. Heads-Up, Sit & Go, Cribbage and duels have no cut.`,
  },
  {
    q: "What are duels?",
    a: "Head-to-head games — Chess, Checkers, Trivia Showdown, Word Race — where both players stake Gold and the winner takes the whole pot. Nothing is taken by the house.",
  },
  {
    q: "Does supporting StackChips get me anything in the game?",
    a: (
      <>
        No. A support payment is
        a voluntary gift toward running costs — it never touches your Gold
        balance, odds, or matchmaking.
      </>
    ),
  },
  {
    q: "I'm playing as a guest. Will I lose my progress?",
    a: "A guest profile lives only in the browser you're using. Sign in from the lobby to carry your Gold, avatar, and collection to an account so a cleared browser can't take them with it. Guests play poker against bots. You need an account to share a table with other people, or to play them for Gold in Heads-Up, Sit & Go, Cribbage and duels.",
  },
];

export function HelpPage() {
  return (
    <main className="legal-page">
      <header className="legal-page-header">
        <div>
          <p className="legal-page-kicker">StackChips · Help</p>
          <h1>Questions, answered.</h1>
        </div>
        <Link className="legal-page-back" href="/">Back to StackChips</Link>
      </header>

      <article className="legal-page-document">
        <BrowserOnly>
          <p>Signed in with Google? <Link href="/auth/reset-password">Set app password</Link> to use the same email, Gold and farm in the mobile app.</p>
        </BrowserOnly>
        <p><Link href="/legal/delete-account">Delete my StackChips account and data</Link></p>
        <dl className="info-faq-list">
          {FAQ.map(({ q, a }) => (
            <div className="info-faq-item" key={q}>
              <dt>{q}</dt>
              <dd>{a}</dd>
            </div>
          ))}
        </dl>

        <p>
          Didn&rsquo;t find it here? Email{" "}
          <a href="mailto:support@stackchips.app">support@stackchips.app</a> and
          a person will answer.
        </p>
      </article>
    </main>
  );
}
