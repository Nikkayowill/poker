"use client";

import { useCallback, useEffect, useState } from "react";
import type { StoredNotification } from "@/lib/notifications/types";
import { notificationLine } from "./notification-copy";

const TOAST_MS = 3200;

interface ToastItem {
  key: string;
  notification: StoredNotification;
}

export function NotificationToast({
  queue,
  onQueued,
}: {
  queue: StoredNotification[];
  onQueued: () => void;
}) {
  const [items, setItems] = useState<ToastItem[]>([]);

  useEffect(() => {
    if (queue.length === 0) return;
    const timer = window.setTimeout(() => {
      setItems((current) => [
        ...current,
        ...queue.map((notification) => ({ key: notification.id, notification })),
      ]);
      onQueued();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [queue, onQueued]);

  const removeItem = useCallback((key: string) => {
    setItems((current) => current.filter((existing) => existing.key !== key));
  }, []);

  return (
    <div className="notification-toast-stack" role="status" aria-live="polite">
      {items.map((item) => (
        <ToastLine key={item.key} itemKey={item.key} notification={item.notification} onDone={removeItem} />
      ))}
    </div>
  );
}

function ToastLine({
  itemKey,
  notification,
  onDone,
}: {
  itemKey: string;
  notification: StoredNotification;
  onDone: (key: string) => void;
}) {
  useEffect(() => {
    const timer = window.setTimeout(() => onDone(itemKey), TOAST_MS);
    return () => window.clearTimeout(timer);
  }, [itemKey, onDone]);

  return <p className="notification-toast">{notificationLine(notification)}</p>;
}
