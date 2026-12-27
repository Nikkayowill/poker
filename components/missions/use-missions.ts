"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { MissionsPayload, MissionView } from "@/lib/missions/types";
import { subscribeHub } from "@/lib/hub/hub-poller";

export interface MissionsState {
  data: MissionsPayload | null;
  justCompleted: MissionView[];
  clearCompleted: () => void;
}

export function useMissions(): MissionsState {
  const [data, setData] = useState<MissionsPayload | null>(null);
  const [justCompleted, setJustCompleted] = useState<MissionView[]>([]);
  const previousCompleted = useRef<Map<string, boolean>>(new Map());

  const clearCompleted = useCallback(() => setJustCompleted([]), []);

  useEffect(() => {
    return subscribeHub(["missions"], (payload) => {
      const next = payload.missions;
      if (!next) return;

      const newlyCompleted: MissionView[] = [];
      for (const mission of [...next.daily, ...next.weekly]) {
        if (mission.completed && previousCompleted.current.get(mission.code) === false) {
          newlyCompleted.push(mission);
        }
        previousCompleted.current.set(mission.code, mission.completed);
      }

      setData(next);
      if (newlyCompleted.length > 0) {
        setJustCompleted((current) => [...current, ...newlyCompleted]);
      }
    });
  }, []);

  return { data, justCompleted, clearCompleted };
}
