import Link from "next/link";
import { CHALLENGEABLE_DUELS } from "@/lib/pvp/duel-list";
import { STAKES_TIERS, TIER_CONFIG } from "@/lib/game/tiers";

type RankingCard = { rank: string; suit: "♠" | "♥" | "♦" | "♣" };

const HAND_RANKINGS: Array<{ name: string; description: string; cards: RankingCard[] }> = [
  {
    name: "Royal flush",
    description: "A, K, Q, J, 10 — all in the same suit.",
    cards: [
      { rank: "A", suit: "♠" }, { rank: "K", suit: "♠" }, { rank: "Q", suit: "♠" },
      { rank: "J", suit: "♠" }, { rank: "10", suit: "♠" },
    ],
  },
  {
    name: "Straight flush",
    description: "Five cards in sequence, all in the same suit.",
    cards: [
      { rank: "9", suit: "♥" }, { rank: "8", suit: "♥" }, { rank: "7", suit: "♥" },
      { rank: "6", suit: "♥" }, { rank: "5", suit: "♥" },
    ],
  },
  {
    name: "Four of a kind",
    description: "Four cards of the same rank.",
    cards: [
      { rank: "7", suit: "♠" }, { rank: "7", suit: "♥" }, { rank: "7", suit: "♦" },
      { rank: "7", suit: "♣" }, { rank: "K", suit: "♠" },
    ],
  },
  {
    name: "Full house",
    description: "Three of a kind plus a pair.",
    cards: [
      { rank: "Q", suit: "♠" }, { rank: "Q", suit: "♥" }, { rank: "Q", suit: "♦" },
      { rank: "4", suit: "♣" }, { rank: "4", suit: "♠" },
    ],
  },
  {
    name: "Flush",
    description: "Five cards of the same suit, not in sequence.",
    cards: [
      { rank: "A", suit: "♥" }, { rank: "9", suit: "♥" }, { rank: "7", suit: "♥" },
      { rank: "4", suit: "♥" }, { rank: "2", suit: "♥" },
    ],
  },
  {
    name: "Straight",
    description: "Five cards in sequence, with any mix of suits.",
    cards: [
      { rank: "9", suit: "♠" }, { rank: "8", suit: "♥" }, { rank: "7", suit: "♦" },
      { rank: "6", suit: "♣" }, { rank: "5", suit: "♠" },
    ],
  },
  {
    name: "Three of a kind",
    description: "Three cards of the same rank.",
    cards: [
      { rank: "J", suit: "♠" }, { rank: "J", suit: "♦" }, { rank: "J", suit: "♣" },
      { rank: "8", suit: "♥" }, { rank: "3", suit: "♠" },
    ],
  },
  {
    name: "Two pair",
    description: "Two different pairs.",
    cards: [
      { rank: "A", suit: "♠" }, { rank: "A", suit: "♥" }, { rank: "9", suit: "♦" },
      { rank: "9", suit: "♣" }, { rank: "4", suit: "♠" },
    ],
  },
  {
    name: "One pair",
    description: "Two cards of the same rank.",
    cards: [
      { rank: "K", suit: "♠" }, { rank: "K", suit: "♥" }, { rank: "8", suit: "♦" },
      { rank: "5", suit: "♣" }, { rank: "2", suit: "♠" },
    ],
  },
  {
    name: "High card",
    description: "Compare the highest cards first, then the next highest until a tie breaks.",
    cards: [
      { rank: "A", suit: "♠" }, { rank: "Q", suit: "♥" }, { rank: "9", suit: "♦" },
      { rank: "7", suit: "♣" }, { rank: "4", suit: "♠" },
    ],
  },
];

export function HowToPlayPage() {
  return (
    <main className="legal-page">
      <header className="legal-page-header">
        <div>
          <p className="legal-page-kicker">StackChips · How to Play</p>
          <h1>How to play StackChips</h1>
        </div>
        <Link className="legal-page-back" href="/">Back to StackChips</Link>
      </header>

      <article className="legal-page-document">
        <nav aria-label="Game guides">
          <ul>
            <li><a href="#poker">Texas Hold’em</a> and <a href="#rankings">hand rankings</a></li>
            <li><a href="#duels">Duels and Cribbage</a></li>
            <li><a href="#puzzles">Daily puzzles</a></li>
            <li><a href="#stackacres">StackAcres</a></li>
            <li><a href="#stackdead">StackDead</a></li>
          </ul>
        </nav>

        <section className="info-page-section" id="poker">
          <h2>Six-seat Texas Hold’em</h2>
          <p>
            Choose a table and bring its buy-in from your Gold balance. Play only the stack in
            front of you during a hand. Two seats post the small and big blinds automatically.
            The blinds move clockwise after each hand. Guests face computer opponents. Regular
            tables can include both people and computer opponents.
          </p>
          <ol>
            <li><strong>Preflop</strong> — everyone gets two private hole cards. Betting starts left of the big blind.</li>
            <li><strong>Flop</strong> — three shared community cards are dealt face up, then another round of betting.</li>
            <li><strong>Turn</strong> — a fourth community card, then betting.</li>
            <li><strong>River</strong> — the fifth and final community card, then a last round of betting.</li>
            <li><strong>Showdown</strong> — make the best five-card hand using any combination of your two cards and the five on the board. Each pot goes to the best eligible hand. Tied winners split that pot. The house takes no cut.</li>
          </ol>
          <p>
            A hand can also end early — everyone but one player folds, and the
            pot goes to whoever&rsquo;s left without a showdown.
          </p>
        </section>

        <section className="info-page-section">
          <h2>Betting on each street</h2>
          <ul>
            <li><strong>Check</strong> — pass when you owe nothing, including when the big blind comes back to you unraised.</li>
            <li><strong>Bet</strong> — put in the first chips on a betting round.</li>
            <li><strong>Call</strong> — match the bet, or put in your remaining chips if you have less.</li>
            <li><strong>Raise</strong> — increase the bet by at least the last full raise, or the size of the opening bet if nobody has raised.</li>
            <li><strong>Fold</strong> — leave the hand and give up any chips already committed.</li>
            <li><strong>All-in</strong> — commit your remaining stack. A short all-in can be less than the minimum raise. By itself it does not reopen raising for players who already acted.</li>
          </ul>
        </section>

        <section className="info-page-section">
          <h2>All-in and side pots</h2>
          <p>
            Suppose three players put in 100, 250 and 250 chips and nobody folds. The first 100
            from each player makes a main pot of 300 that anyone can win. The other two players
            compete for a separate 300-chip side pot. More all-ins at different amounts can create
            more side pots.
          </p>
        </section>

        <section className="info-page-section">
          <h2>Blinds by stakes</h2>
          <p>Buy-in and blinds are fixed per table — pick a stakes level, and that&rsquo;s what you&rsquo;re playing.</p>
          <ul>
            {STAKES_TIERS.map((tier) => {
              const config = TIER_CONFIG[tier];
              return (
                <li key={tier}>
                  <strong>{config.label} Gold</strong> buy-in — {config.smallBlind.toLocaleString()} / {config.bigBlind.toLocaleString()} blinds
                </li>
              );
            })}
          </ul>
        </section>

        <section className="info-page-section">
          <h2>Busting and rebuying</h2>
          <p>
            At a regular table, wait for your last hand to finish. If your stack is empty,
            you sit out until you rebuy at the table’s fixed amount. If you are short, check{" "}
            <Link href="/rewards">Rewards</Link> for a recovery top-up and other ways to earn Gold.
          </p>
        </section>

        <section className="info-page-section">
          <h2>Poker tournaments</h2>
          <p>
            Sign in to enter. Both formats use human players, increasing blinds and no rebuys.
            In <Link href="/games/heads-up">Heads-Up</Link>, play one opponent for both stacks.
            In a <Link href="/games/sit-and-go">Sit &amp; Go</Link>, up to six players compete.
            The last player with chips takes the combined entry fees.
          </p>
        </section>

        <section className="info-page-section" id="rankings">
          <h2>Hand rankings, best to worst</h2>
          <p className="hand-ranking-intro">The examples below show the pattern to look for. Suits never break a tie in Hold&rsquo;em.</p>
          <ol className="hand-ranking-list">
            {HAND_RANKINGS.map((hand) => (
              <li className="hand-ranking-item" key={hand.name}>
                <div className="hand-ranking-cards" aria-label={`${hand.name} example`}>
                  {hand.cards.map((card, index) => (
                    <span className={`ranking-card ${card.suit === "♥" || card.suit === "♦" ? "ranking-card-red" : ""}`} key={`${card.rank}-${card.suit}-${index}`}>
                      <span>{card.rank}</span>
                      <span aria-hidden="true">{card.suit}</span>
                    </span>
                  ))}
                </div>
                <div className="hand-ranking-copy">
                  <strong>{hand.name}</strong>
                  <span>{hand.description}</span>
                </div>
              </li>
            ))}
          </ol>
        </section>

        <section className="info-page-section" id="duels">
          <h2>Duels and Cribbage</h2>
          <p>
            For a duel, sign in and challenge a player. Both players put up the same Gold stake.
            The winner takes both stakes. A draw returns each player’s stake.
          </p>
          <ul>
            {CHALLENGEABLE_DUELS.map(({ id, label }) => (
              <li key={id}><Link href={`/games/${id}`}>{label}</Link></li>
            ))}
          </ul>
          <p>
            <Link href="/games/cribbage">Cribbage</Link> seats three or four players. Discard to
            the dealer’s crib, take turns playing cards without pushing the count over 31, then
            score your hands. The dealer also scores the crib. The first player to 121 wins the pot.
          </p>
        </section>

        <section className="info-page-section" id="puzzles">
          <h2>Daily puzzles</h2>
          <p>
            In <Link href="/games/word-stack">Word Stack</Link>, guess a five-letter word in six tries.
            Green means a letter is in the right spot. Gold means it belongs elsewhere.
            In <Link href="/games/connections">Connections</Link>, sort 16 words into four groups
            of four before you run out of mistakes.
          </p>
          <p>
            Choose before opening each daily board. Play the shared puzzle for free or stake Gold
            on a private puzzle. Check the payout first. A late solve can return less than your
            stake, and a failed round loses it. You can also try <Link href="/games/sudoku">Sudoku</Link>{" "}
            or <Link href="/games/minesweeper">Minesweeper</Link>.
          </p>
        </section>

        <section className="info-page-section" id="stackacres">
          <h2>StackAcres</h2>
          <p>
            Open <Link href="/games/stackacres">StackAcres</Link> with your phone sideways or on a
            computer. Select Play and sign in with a verified account. During the private beta, select
            Request access and wait for the game owner to approve you. Once approved, pick an empty
            slot for a new farm or a named farm to continue.
            Sign in to the same account when switching devices.
          </p>
          <p>
            Start by digging a bed, planting seeds and watering the soil. Check your crops each
            morning and harvest when ripe. Bring produce to the Market, look after your animals
            and sleep at home to start the next day. Your farm saves as you play. Let saving
            finish before closing the game.
          </p>
        </section>

        <section className="info-page-section" id="stackdead">
          <h2>StackDead</h2>
          <p>
            Survive waves of zombies in <Link href="/stackdead">StackDead</Link>. On touchscreens,
            move with your left thumb and tap to aim and fire. On a keyboard, move with WASD,
            aim with the mouse, click to fire and press R to reload.
          </p>
          <p>
            Hold Use or E beside a window to repair it. Spend points on weapons and ammunition.
            Give yourself space to recover health between attacks. Scores and medals stay in this browser.
          </p>
        </section>
      </article>
    </main>
  );
}
