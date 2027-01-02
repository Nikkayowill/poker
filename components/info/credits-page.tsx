import Link from "next/link";

export function CreditsPage() {
  return (
    <main className="legal-page">
      <header className="legal-page-header">
        <div>
          <p className="legal-page-kicker">StackChips · Credits</p>
          <h1>Art and sound credits</h1>
        </div>
        <Link className="legal-page-back" href="/">Back to StackChips</Link>
      </header>

      <article className="legal-page-document">
        <section className="info-page-section">
          <h2>How the farm is drawn</h2>
          <p>
            StackAcres uses LimeZu buildings and interiors, Mana Seed grass and characters adapted from
            the Liberated Pixel Cup collection. The credits below cover the farm, StackDead and their soundtracks.
          </p>
        </section>

        <section className="info-page-section">
          <h2>Generated art</h2>
          <p>
            Earlier StackAcres artwork created locally with FLUX.1-schnell includes the cow, hen,
            sheep, ox, hog, Ray, barn, windmill, trowel, iron shovel and golden spade. See the
            individual sprite credits below for the current characters and clothing.
          </p>
        </section>

        <section className="info-page-section">
          <h2>Licensed &amp; sourced art</h2>
          <ul>
            <li>
              <strong>Outdoor grass</strong> — Mana Seed&rsquo;s Gentle Forest (v01) by{" "}
              <a href="https://seliel-the-shaper.itch.io/">Seliel the Shaper</a>, with colours adjusted for StackAcres.
            </li>
            <li>
              <strong>StackAcres buildings, scenery and rooms</strong> — from{" "}
              <a href="https://limezu.itch.io/">LimeZu</a>&rsquo;s Modern Farm, Modern Exteriors and Modern Interiors
              packs.
            </li>
            <li>
              <strong>StackAcres characters, clothing and dialogue portraits</strong> — adapted from the{" "}
              <a href="https://github.com/LiberatedPixelCup/Universal-LPC-Spritesheet-Character-Generator">
                Universal LPC Spritesheet Character Generator
              </a>
              . The <a href="/stackacres-td/characters/CREDITS.md">individual sprite credits</a> list the artists,
              licences and modifications. The LPC Revised baskets, crate and produce are also credited there.
            </li>
            <li>
              <strong>The forest beyond the edge of the map</strong> — the trees seen past the edge of the outdoor
              maps are{" "}
              <a href="https://opengameart.org/content/lpc-trees">[LPC] Trees</a> by bluecarrot16, Jetrel, Zabin,
              Hyptosis, Surt, Buch, Johann Charlot, Stephen Challener, Gaurav Munjal, Ivan Voirol, Guido Bos, Yar,
              Paulina Riva, William Thompson, Casper Nilsson, ansimuz, qubodup, Bart K., Blarumyrran, Lanea
              Zimmerman, Leonard Pabin, Chris Phillips, Barbara Rivera and Talosaurus, under CC-BY-SA 3.0 (some also
              GPL 3.0). The full list is in{" "}
              <a href="/stackdead/art/lpc/CREDITS-trees.txt">CREDITS-trees.txt</a>.
            </li>
            <li>
              <strong>Lettering</strong> — Pixelify Sans by Stefie Justprince
              and Baloo 2 by Ek Type, both under the SIL Open Font License.
            </li>
          </ul>
        </section>

        <section className="info-page-section">
          <h2>StackDead</h2>
          <ul>
            <li>
              <strong>The survivor and the zombies</strong> — built from the{" "}
              <a href="https://github.com/LiberatedPixelCup/Universal-LPC-Spritesheet-Character-Generator">
                Universal LPC Spritesheet Character Generator
              </a>
              , art from the Liberated Pixel Cup collection on OpenGameArt. Drawn by bluecarrot16, JaidynReiman,
              Benjamin K. Smith (BenCreating), Evert, Eliza Wyatt (ElizaWy), TheraHedwig, MuffinElZangano, Durrani,
              Johannes Sjölund (wulax), Stephen Challener (Redshrike), Manuel Riecke (MrBeast), Joe White, Nila122,
              Mandi Paugh, Pierre Vigier (pvigier), Matthew Krohn (makrohn), Marcel van de Steeg (MadMarcel), Nyom,
              Napsio (Vitruvian Studio) and Michael Whitlock (bigbeargames), under OGA-BY 3.0, CC-BY 3.0, CC-BY-SA 3.0
              and GPL. Piece by piece in{" "}
              <a href="/stackdead/art/people/CREDITS.md">CREDITS.md</a>. The blood is added by a script.
            </li>
            <li>
              <strong>The map</strong> — the ground, water, trees, farmhouse, barn, workshop, bus, church, cottage, graves,
              boulders, rowboat, reeds and barrels come from StackAcres&rsquo; earlier art. The ground, water and
              rocks are the Liberated Pixel Cup terrain set on OpenGameArt, drawn by Lanea Zimmerman (Sharm), Daniel
              Eddeland, Casper Nilsson, Johann Charlot, Skyler Robert Colladay, Stephen Challener (Redshrike), Charles
              Sanchez (CharlesGabriel), Manuel Riecke (MrBeast) and Daniel Armstrong (HughSpectrum), under CC-BY-SA 3.0
              (some also GPL 3.0), listed in <a href="/stackdead/art/lpc/Attribution.txt">Attribution.txt</a>. The
              trees are [LPC] Trees, credited above. The buildings, barrels and street pieces are{" "}
              <a href="https://github.com/ElizaWy/LPC">LPC Revised</a>, drawn by Eliza Wyatt (ElizaWy), Lanea
              Zimmerman (Sharm), bluecarrot16, Hyptosis, Richard Kettering (Jetrel) and YuriNikolai, under OGA-BY 3.0,
              listed in <a href="/stackdead/art/lpc/rooms-CREDITS.md">rooms-CREDITS.md</a>. The silo, windmill, guard tower, smokestack,
              plant, mine, bridge, corn, cellar hatch and gates were drawn pixel by pixel for this game, and so were
              the guns and muzzle flashes. These are original game assets.
            </li>
            <li>
              <strong>Sound and music</strong> — all CC0. Gun shots are from The Free Firearm Sound Library by
              Ylmir. The music is Post-Apocalyptic Morning, Afternoon and Night by MintoDog. The zombie voices are
              from artisticdude&rsquo;s Zombies Sound Pack and saturn91&rsquo;s Zomby sfx pack. Hits, footsteps and
              menu clicks are Kenney sound packs. Reloads come from Joaken and other OpenGameArt authors, the
              heartbeat from estevinho and the alarm from qubodup. Every sound, with its source page, is in{" "}
              <a href="/stackdead/audio/CREDITS.md">CREDITS.md</a>.
            </li>
            <li>
              <strong>Lettering</strong> — Baloo 2 by Ek Type, under the SIL Open Font License.
            </li>
          </ul>
        </section>

        <section className="info-page-section">
          <h2>StackAcres music</h2>
          <p>The title screen and farm use The Seasons Music Pack by Micah Fischer.</p>
        </section>

        <section className="info-page-section">
          <h2>Unattributed, pending a source</h2>
          <ul>
            <li>
              <strong>Wild flora</strong> — our records describe a supplied isometric plant pack
              with trees, bushes, grass and weeds. The pack name and licence are still unconfirmed.
            </li>
          </ul>
        </section>
      </article>
      <footer className="legal-page-footer">
        <Link href="/about">About StackChips</Link>
        <a href="mailto:support@stackchips.app?subject=Credits">Report a missing credit</a>
      </footer>
    </main>
  );
}
