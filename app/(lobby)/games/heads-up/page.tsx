import type { Metadata } from "next";
import { HeadsUpShell } from "@/components/heads-up/heads-up-shell";

export const metadata: Metadata = {
  title: "Heads-Up Poker · StackChips",
};

export default function HeadsUpPage() {
  return <HeadsUpShell />;
}
