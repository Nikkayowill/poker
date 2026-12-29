import "server-only";
import { characterAvatarCosmetics } from "@/lib/cosmetics/catalog";
import { awardCosmetic, listOwnedCosmetics } from "./cosmetics-store";
import { getLifetimeStats } from "./stats-store";

const unlockable = characterAvatarCosmetics.filter((item) => item.unlock);

export async function checkAvatarUnlocks(profileIds: string[]): Promise<void> {
  if (unlockable.length === 0) return;
  await Promise.all(profileIds.map(async (profileId) => {
    const stats = await getLifetimeStats(profileId);
    if (!stats) return;
    const owned = await listOwnedCosmetics(profileId);
    for (const item of unlockable) {
      if (owned.includes(item.id)) continue;
      const unlock = item.unlock!;
      const met = "handsWon" in unlock
        ? stats.handsWon >= unlock.handsWon
        : stats.totalChipsWon >= unlock.chipsWon;
      if (met) await awardCosmetic(profileId, item.id);
    }
  }));
}
