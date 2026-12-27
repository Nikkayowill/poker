import type { Metadata } from "next";
import { CribbageShell } from "@/components/cribbage/cribbage-shell";
import { CribbageBoard } from "@/components/cribbage/cribbage-board";

export const metadata: Metadata = {
  title: "Cribbage · StackChips",
};

export default function CribbagePage() {
  return <CribbageShell Board={CribbageBoard} />;
}
