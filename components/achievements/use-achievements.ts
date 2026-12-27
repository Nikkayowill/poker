"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { AchievementsPayload, AchievementView } from "@/lib/achievements/types";
import { subscribeHub } from "@/lib/hub/hub-poller";

interface AchievementsState {
  data: AchievementsPayload | null;
  justUnlocked: AchievementView[];
  clearUnlocked: () => void;
}

export function useAchievements(): AchievementsState {
  const [data, setData] = useState<AchievementsPayload | null>(null);
  const [justUnlocked, setJustUnlocked] = useState<AchievementView[]>([]);
  const previousUnlocked = useRef<Map<string, boolean>>(new Map());

  const clearUnlocked = useCallback(() => setJustUnlocked([]), []);

  useEffect(() => {
    return subscribeHub(["achievements"], (payload) => {
      const next = payload.achievements;
      if (!next) return;

      const newlyUnlocked: AchievementView[] = [];
      for (const achievement of next.achievements) {
        if (achievement.unlocked && previousUnlocked.current.get(achievement.code) === false) {
          newlyUnlocked.push(achievement);
        }
        previousUnlocked.current.set(achievement.code, achievement.unlocked);
      }

      setData(next);
      if (newlyUnlocked.length > 0) {
        setJustUnlocked((current) => [...current, ...newlyUnlocked]);
      }
    });
  }, []);

  return { data, justUnlocked, clearUnlocked };
}
