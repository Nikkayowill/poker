import Link from "next/link";

export function AboutPage() {
  return (
    <main className="legal-page">
      <header className="legal-page-header">
        <div>
          <p className="legal-page-kicker">StackChips · About</p>
          <h1>About StackChips</h1>
        </div>
        <Link className="legal-page-back" href="/">Back to StackChips</Link>
      </header>

      <article className="legal-page-document">
        <p>
          StackChips is a collection of games operated from Nova Scotia, Canada. Players must be at
          least 18 or the age of majority where they live, whichever is higher.
        </p>
        <section className="info-page-section">
          <h2>At the tables</h2>
          <p>
            Play six-seat Texas Hold’em, enter a Sit &amp; Go or challenge one player in Heads-Up.
            Regular poker tables can include computer opponents. Sign in to play other people for Gold
            in poker, Cribbage or duels such as Chess and Word Race. For a solo round, try Word Stack,
            Connections or Sudoku. <Link href="/how-to-play">Read the game guides</Link>.
          </p>
          <p>
            Gold is a virtual currency for simulated bets, entries and rewards. It has no cash value.
            There are no withdrawals or real-world prizes. You can <Link href="/rewards">earn Gold</Link>{" "}
            without paying. Voluntary support helps run the games and gives no competitive advantage.
          </p>
        </section>
        <section className="info-page-section">
          <h2>On the farm and after dark</h2>
          <p>
            In <Link href="/games/stackacres">StackAcres</Link>, grow crops, raise animals and supply
            a town. The farm has its own site and uses your StackChips profile. We sometimes offer free access.
            When a purchase is offered, one payment unlocks the game for that account.
          </p>
          <p>
            In <Link href="/stackdead">StackDead</Link>, defend a farmhouse against waves of zombies
            on your own or with friends. Your best scores and medals stay on the device where you play.
          </p>
        </section>
      </article>
      <footer className="legal-page-footer">
        <Link href="/help">Player support</Link>
        <Link href="/credits">Art and sound credits</Link>
        <Link href="/legal/terms">Terms of Service</Link>
        <Link href="/legal/privacy">Privacy Policy</Link>
      </footer>
    </main>
  );
}
