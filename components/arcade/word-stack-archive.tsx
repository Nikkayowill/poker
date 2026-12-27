"use client";

import { WordStackBoard } from "@/components/arcade/word-stack-board";
import { DailyArchive } from "@/components/arcade/daily-archive";

export function WordStackArchive() {
  return <DailyArchive game="word-stack" name="Word Stack" Board={WordStackBoard} />;
}
