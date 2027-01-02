import type { Metadata } from "next";
import { HowToPlayPage } from "@/components/info/how-to-play-page";

export const metadata: Metadata = {
  title: "How to Play · StackChips",
  description: "Learn poker hand rankings, duels, Cribbage and daily puzzles, start a farm in StackAcres or survive a night in StackDead.",
};

export default function Page() {
  return <HowToPlayPage />;
}
