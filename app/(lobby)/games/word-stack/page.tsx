import type { Metadata } from "next";
import { WordStackBoard } from "@/components/arcade/word-stack-board";

export const metadata: Metadata = {
  title: "Daily Word Stack · StackChips",
};

export default function WordStackPage() {
  return <WordStackBoard />;
}
