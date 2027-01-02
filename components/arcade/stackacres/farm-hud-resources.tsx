import type { PlayerProfile } from "@/lib/profile/types";
import { ENERGY_MAX } from "@/lib/stackacres/energy";
import { StackAcresPixelIcon } from "./stackacres-pixel-icon";

type Props = {
  energy: number;
  profile: Pick<PlayerProfile, "goldBalance" | "unlimitedGold"> | null;
};

export function FarmHudResources({ energy, profile }: Props) {
  const percent = Math.round(100 * energy / ENERGY_MAX);
  const gold = profile?.unlimitedGold ? "∞" : profile ? profile.goldBalance.toLocaleString() : "—";

  return (
    <div className="sa-hud-resources">
      <span
        className="sa-energy"
        role="meter"
        aria-label="Energy"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent}
        aria-valuetext={`${percent}%`}
        data-low={percent <= 10}
        title="Eat from your Lunch Bag, cook at a campfire or stove, or sleep to refill energy."
      >
        <StackAcresPixelIcon name="energy" />
        <span className="sa-hud-level">
          <strong>{percent}%</strong>
          <span className="sa-hud-track" aria-hidden="true">
            <span style={{ width: `${percent}%` }} />
          </span>
        </span>
      </span>
      <span className="gold-balance floor-wallet" data-tour="sa-gold-balance" title="Gold">
        <StackAcresPixelIcon name="coin" />
        <span className="sa-sr">Gold </span>
        <strong>{gold}</strong>
      </span>
    </div>
  );
}
