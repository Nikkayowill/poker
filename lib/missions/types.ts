/** Wire types live here because the store behind them is server-only. */

export type MissionCadence = "daily" | "weekly";

export interface MissionDefinition {
  code: string;
  cadence: MissionCadence;
  metric: string;
  target: number;
  rewardGold: number;
  /** True only for a metric that should count at most once per UTC day. */
  dedupeDaily: boolean;
  title: string;
  description: string;
  sortOrder: number;
}

export interface MissionView {
  code: string;
  cadence: MissionCadence;
  title: string;
  description: string;
  progress: number;
  target: number;
  rewardGold: number;
  completed: boolean;
  periodEnd: string;
}

export interface MissionsPayload {
  daily: MissionView[];
  weekly: MissionView[];
}
