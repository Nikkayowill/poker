import type { Metadata } from "next";
import { WordStackArchive } from "@/components/arcade/word-stack-archive";

export const metadata: Metadata = {
  title: "Word Stack Archive · StackChips",
};

export default function WordStackArchivePage() {
  return <WordStackArchive />;
}
