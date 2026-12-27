export type NotificationKind =
  | "friend_request_received"
  | "friend_request_accepted"
  | "achievement_unlocked"
  | "mission_completed";

export interface NotificationPayloadMap {
  friend_request_received: { fromProfileId: string; fromDisplayName: string };
  friend_request_accepted: { fromProfileId: string; fromDisplayName: string };
  achievement_unlocked: { code: string; title: string; rewardGold: number; rewardCosmeticId: string | null };
  mission_completed: { code: string; title: string; rewardGold: number };
}

export type StoredNotification = {
  [K in NotificationKind]: {
    id: string;
    kind: K;
    payload: NotificationPayloadMap[K];
    createdAt: string;
    readAt: string | null;
  };
}[NotificationKind];

export interface NotificationsPayload {
  notifications: StoredNotification[];
  unreadCount: number;
}
