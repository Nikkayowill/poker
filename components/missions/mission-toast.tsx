"use client";

import type { MissionView } from "@/lib/missions/types";
import { ToastStack } from "@/components/toast-stack";

function toToast(mission: MissionView) {
  return {
    key: `${mission.code}:${mission.periodEnd}`,
    text: `Mission complete: ${mission.title} (+${mission.rewardGold.toLocaleString()} Gold)`,
  };
}

export function MissionToast({ queue, onQueued }: { queue: MissionView[]; onQueued: () => void }) {
  return <ToastStack className="mission-toast" queue={queue} toToast={toToast} onQueued={onQueued} />;
}
