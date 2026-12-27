"use client";

import type { StoredNotification } from "@/lib/notifications/types";
import { ToastStack } from "@/components/toast-stack";
import { notificationLine } from "./notification-copy";

function toToast(notification: StoredNotification) {
  return { key: notification.id, text: notificationLine(notification) };
}

export function NotificationToast({ queue, onQueued }: { queue: StoredNotification[]; onQueued: () => void }) {
  return <ToastStack className="notification-toast" queue={queue} toToast={toToast} onQueued={onQueued} />;
}
