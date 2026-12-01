import type { Metadata } from "next";
import { CreditsPage } from "@/components/info/credits-page";

export const metadata: Metadata = {
  title: "Credits · StackChips",
  description: "Where the art and audio in StackAcres and StackDead came from.",
};

export default function Page() {
  return <CreditsPage />;
}
