import { seatArtCharacter, seatArtSrc } from "@/lib/scene/seat-art";

const CENTER_CHARACTER_ID = "character25";
const LEFT_CHARACTER_ID = "character28";
const RIGHT_CHARACTER_ID = "character14";

const FLANK_ANGLE = 20;

function CastMember({
  characterId,
  angle,
  mirror,
  className,
}: {
  characterId: string;
  angle: number;
  mirror: boolean;
  className: string;
}) {
  if (!seatArtCharacter(characterId)) return null;
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      className={className}
      src={seatArtSrc(characterId, angle)}
      alt=""
      draggable={false}
      style={{ transform: mirror ? "scaleX(-1)" : undefined }}
    />
  );
}

export function EntryHero() {
  return (
    <div className="entry-hero" aria-hidden="true">
      <div className="entry-hero-glow" />
      <div className="entry-hero-cast">
        <CastMember
          characterId={LEFT_CHARACTER_ID}
          angle={FLANK_ANGLE}
          mirror
          className="entry-hero-side entry-hero-side-left"
        />
        <div className="entry-hero-center">
          <CastMember
            characterId={CENTER_CHARACTER_ID}
            angle={0}
            mirror={false}
            className="entry-hero-center-img"
          />
          <span className="entry-hero-glint entry-hero-glint-1" />
          <span className="entry-hero-glint entry-hero-glint-2" />
          <span className="entry-hero-glint entry-hero-glint-3" />
          <span className="entry-hero-glint entry-hero-glint-4" />
        </div>
        <CastMember
          characterId={RIGHT_CHARACTER_ID}
          angle={FLANK_ANGLE}
          mirror={false}
          className="entry-hero-side entry-hero-side-right"
        />
      </div>
    </div>
  );
}
