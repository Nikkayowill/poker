import type { Metadata } from "next";
import { LegalPage } from "@/components/legal/legal-page";

export const metadata: Metadata = {
  title: "Gold Purchase Disclosure · StackChips",
  description: "How Gold packs work, where they are available and what happens after a refund or dispute.",
};

export default function GoldDisclosurePage() {
  return <LegalPage slug="gold_disclosure" />;
}
