"use client";

import { useCallback, useEffect, useState } from "react";
import type { MissionView } from "@/lib/missions/types";

const TOAST_MS = 3200;

interface ToastItem {
  key: string;
  mission: MissionView;
}

export function MissionToast({
  queue,
  onQueued,
}: {
  queue: MissionView[];
  onQueued: () => void;
}) {
  const [items, setItems] = useState<ToastItem[]>([]);

  useEffect(() => {
    if (queue.length === 0) return;
    const timer = window.setTimeout(() => {
      setItems((current) => [
        ...current,
        ...queue.map((mission) => ({ key: `${mission.code}:${mission.periodEnd}`, mission })),
      ]);
      onQueued();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [queue, onQueued]);

  const removeItem = useCallback((key: string) => {
    setItems((current) => current.filter((existing) => existing.key !== key));
  }, []);

  return (
    <div className="mission-toast-stack" role="status" aria-live="polite">
      {items.map((item) => (
        <ToastLine key={item.key} itemKey={item.key} mission={item.mission} onDone={removeItem} />
      ))}
    </div>
  );
}

function ToastLine({
  itemKey,
  mission,
  onDone,
}: {
  itemKey: string;
  mission: MissionView;
  onDone: (key: string) => void;
}) {
  useEffect(() => {
    const timer = window.setTimeout(() => onDone(itemKey), TOAST_MS);
    return () => window.clearTimeout(timer);
  }, [itemKey, onDone]);

  return (
    <p className="mission-toast">
      {`Mission complete: ${mission.title} (+${mission.rewardGold.toLocaleString()} Gold)`}
    </p>
  );
}
