/** What a soil bed is made of. Only one tier exists; the `homestead_soil_tiles` column stays. */

export const SOIL_TIERS = ["dirt"] as const;

export type SoilTier = (typeof SOIL_TIERS)[number];

/** The migration's own column default has to match it by hand (a DDL default cannot import this). */
export const SOIL_DEFAULT_TIER: SoilTier = "dirt";

export function isSoilTier(value: unknown): value is SoilTier {
  return typeof value === "string" && (SOIL_TIERS as readonly string[]).includes(value);
}

export function toSoilTier(value: unknown): SoilTier {
  return isSoilTier(value) ? value : SOIL_DEFAULT_TIER;
}
