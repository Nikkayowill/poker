import type { Metadata } from "next";
import { AnteUpMemory } from "@/components/arcade/ante-up-memory";

export const metadata: Metadata = {
  title: "Memory Match · StackChips",
};

export default function MemoryPage() {
  return <AnteUpMemory />;
}
