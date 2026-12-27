"use client";

import type { AchievementView } from "@/lib/achievements/types";
import { ToastStack } from "@/components/toast-stack";
import { cosmeticById } from "@/lib/cosmetics/catalog";

function toToast(achievement: AchievementView) {
  const cosmetic = achievement.rewardCosmeticId ? cosmeticById(achievement.rewardCosmeticId)?.name : null;
  const reward = `+${achievement.rewardGold.toLocaleString()} Gold${cosmetic ? ` + ${cosmetic}` : ""}`;
  return { key: achievement.code, text: `Achievement unlocked: ${achievement.title} (${reward})` };
}

export function AchievementToast({ queue, onQueued }: { queue: AchievementView[]; onQueued: () => void }) {
  return <ToastStack className="mission-toast" queue={queue} toToast={toToast} onQueued={onQueued} />;
}
