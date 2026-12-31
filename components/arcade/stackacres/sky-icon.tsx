import { CloudLightning, CloudRain, CloudSnow, Moon, Snowflake, Sun, ThermometerSun, type LucideIcon } from "lucide-react";
import { skyMark, type Sky, type SkyMark } from "@/lib/stackacres-td/sky";

/** What each sky is called aloud, for the clock's label. */
export const SKY_WORDS: Readonly<Record<Sky, string>> = {
  fair: "Fair",
  rain: "Rain",
  storm: "Storm",
  snow: "Snow",
  frost: "Frost",
  heat: "Heatwave",
};

const ICONS: Readonly<Record<SkyMark, LucideIcon>> = {
  storm: CloudLightning,
  rain: CloudRain,
  snow: CloudSnow,
  moon: Moon,
  frost: Snowflake,
  heat: ThermometerSun,
  sun: Sun,
};

/** The mark beside the farm clock: what the sky is doing (`skyMark` says which). */
export function SkyIcon({ sky, night, size = 14 }: { sky: Sky; night: boolean; size?: number }) {
  const Icon = ICONS[skyMark(sky, night)];
  return <Icon size={size} aria-hidden="true" />;
}
