import Link from "next/link";

/**
 * Art/audio attribution for StackAcres and StackDead. StackAcres' world is
 * LimeZu art; what is still from other sources is credited here.
 *
 * Reuses the /legal shell + .info-page-section like How to Play. Sourcing
 * here came from stackacres-sprites.ts's own header comment and the git
 * history of each asset's introducing commit — see that file before editing
 * this page, since a new sprite belongs there first and here second.
 *
 * Two assets are marked unattributed on purpose rather than guessed: the
 * "isometric plant pack" (44 flora sprites) and the day/dusk/night music
 * have no vendor recorded anywhere in the repo.
 */
export function CreditsPage() {
  return (
    <main className="legal-page">
      <header className="legal-page-header">
        <div>
          <p className="legal-page-kicker">StackChips · Credits</p>
          <h1>Art &amp; sound in StackAcres and StackDead.</h1>
        </div>
        <Link className="legal-page-back" href="/">Back to StackChips</Link>
      </header>

      <article className="legal-page-document">
        <section className="info-page-section">
          <h2>How the farm is drawn</h2>
          <p>
            StackAcres&rsquo; world is LimeZu pixel art. The logo, menus, icons, crops and a few farm sprites are
            drawn for the game in its own pixel art, and the rest is credited below.
          </p>
        </section>

        <section className="info-page-section">
          <h2>Generated art</h2>
          <p>
            The cow, hen, sheep, ox, hog, Ray, the barn, the
            windmill, and the trowel/iron shovel/golden spade tools were all
            generated locally with FLUX.1-schnell, an open-weight
            text-to-image model, from a &ldquo;flat vector&rdquo; prompt Kayo
            picked after comparing several rounds of output. They&rsquo;re
            original art, not a photo or someone else&rsquo;s drawing — no
            license or credit is owed, it&rsquo;s listed here for the record.
          </p>
        </section>

        <section className="info-page-section">
          <h2>Licensed &amp; sourced art</h2>
          <ul>
            <li>
              <strong>The land, the buildings, the rooms and the people of StackAcres</strong> — the Homestead,
              the City, the Far Field, the Deep Woods, every room, and every character and their animations are from{" "}
              <a href="https://limezu.itch.io/">LimeZu</a>&rsquo;s Modern Farm, Modern Exteriors and Modern Interiors
              packs, and the dialogue portraits are from their Modern User Interface pack, all used under their
              licence.
            </li>
            <li>
              <strong>The forest beyond the edge of the map</strong> — the trees seen past the edge of the outdoor
              maps are{" "}
              <a href="https://opengameart.org/content/lpc-trees">[LPC] Trees</a> by bluecarrot16, Jetrel, Zabin,
              Hyptosis, Surt, Buch, Johann Charlot, Stephen Challener, Gaurav Munjal, Ivan Voirol, Guido Bos, Yar,
              Paulina Riva, William Thompson, Casper Nilsson, ansimuz, qubodup, Bart K., Blarumyrran, Lanea
              Zimmerman, Leonard Pabin, Chris Phillips, Barbara Rivera and Talosaurus, under CC-BY-SA 3.0 (some also
              GPL 3.0). The full list is in{" "}
              <a href="/stackstrike/art/lpc/CREDITS-trees.txt">CREDITS-trees.txt</a>.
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
              <a href="/stackstrike/art/people/CREDITS.md">CREDITS.md</a>. The blood is added by a script.
            </li>
            <li>
              <strong>The map</strong> — the ground, water, trees, farmhouse, barn, workshop, bus, church, cottage, graves,
              boulders, rowboat, reeds and barrels come from StackAcres&rsquo; earlier art. The ground, water and
              rocks are the Liberated Pixel Cup terrain set on OpenGameArt, drawn by Lanea Zimmerman (Sharm), Daniel
              Eddeland, Casper Nilsson, Johann Charlot, Skyler Robert Colladay, Stephen Challener (Redshrike), Charles
              Sanchez (CharlesGabriel), Manuel Riecke (MrBeast) and Daniel Armstrong (HughSpectrum), under CC-BY-SA 3.0
              (some also GPL 3.0), listed in <a href="/stackstrike/art/lpc/Attribution.txt">Attribution.txt</a>. The
              trees are [LPC] Trees, credited above. The buildings, barrels and street pieces are{" "}
              <a href="https://github.com/ElizaWy/LPC">LPC Revised</a>, drawn by Eliza Wyatt (ElizaWy), Lanea
              Zimmerman (Sharm), bluecarrot16, Hyptosis, Richard Kettering (Jetrel) and YuriNikolai, under OGA-BY 3.0,
              listed in <a href="/stackstrike/art/lpc/rooms-CREDITS.md">rooms-CREDITS.md</a>. The silo, windmill, guard tower, smokestack,
              plant, mine, bridge, corn, cellar hatch and gates were drawn pixel by pixel for this game, and so were
              the guns and muzzle flashes. Those are original, so no credit is owed.
            </li>
            <li>
              <strong>Sound and music</strong> — all CC0. Gun shots are from The Free Firearm Sound Library by
              Ylmir. The music is Post-Apocalyptic Morning, Afternoon and Night by MintoDog. The zombie voices are
              from artisticdude&rsquo;s Zombies Sound Pack and saturn91&rsquo;s Zomby sfx pack. Hits, footsteps and
              menu clicks are Kenney sound packs. Reloads come from Joaken and other OpenGameArt authors, the
              heartbeat from estevinho and the alarm from qubodup. Every sound, with its source page, is in{" "}
              <a href="/stackstrike/audio/CREDITS.md">CREDITS.md</a>.
            </li>
            <li>
              <strong>Lettering</strong> — Baloo 2 by Ek Type, under the SIL Open Font License.
            </li>
          </ul>
        </section>

        <section className="info-page-section">
          <h2>Unattributed, pending a source</h2>
          <p>
            Two assets currently in the game arrived as files with no vendor
            or license recorded anywhere in the project. They&rsquo;re listed
            here rather than left off entirely:
          </p>
          <ul>
            <li>
              <strong>Wild flora</strong> — the trees, pines, bushes, grass,
              scrub, and weeds scattered across the map come from a supplied
              &ldquo;isometric plant pack,&rdquo; but no pack name or license
              was ever recorded.
            </li>
            <li>
              <strong>Background music</strong> — the day, dusk, and night
              ambient loops have no source on file.
            </li>
          </ul>
        </section>
      </article>
    </main>
  );
}
