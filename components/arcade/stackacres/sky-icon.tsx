import { CloudLightning, CloudRain, CloudSnow, Moon, Snowflake, Sun, ThermometerSun } from "lucide-react";
import type { Sky } from "@/lib/stackacres-td/sky";

/** What each sky is called aloud, for the clock's label. */
export const SKY_WORDS: Readonly<Record<Sky, string>> = {
  fair: "Fair",
  rain: "Rain",
  storm: "Storm",
  snow: "Snow",
  frost: "Frost",
  heat: "Heatwave",
};

/**
 * The mark beside the farm clock: what the sky is doing. Anything falling shows by day and night alike; a dry sky is
 * the sun or the moon, and frost and heat are marked by day, when they matter to the crops in front of the farmer.
 */
export function SkyIcon({ sky, night, size = 14 }: { sky: Sky; night: boolean; size?: number }) {
  const Icon =
    sky === "storm" ? CloudLightning
    : sky === "rain" ? CloudRain
    : sky === "snow" ? CloudSnow
    : night ? Moon
    : sky === "frost" ? Snowflake
    : sky === "heat" ? ThermometerSun
    : Sun;
  return <Icon size={size} aria-hidden="true" />;
}
