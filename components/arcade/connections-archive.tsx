"use client";

import { ConnectionsBoard } from "@/components/arcade/connections-board";
import { DailyArchive } from "@/components/arcade/daily-archive";

export function ConnectionsArchive() {
  return <DailyArchive game="connections" name="Connections" Board={ConnectionsBoard} />;
}
