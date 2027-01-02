import type { Metadata } from "next";
import { LegalPage } from "@/components/legal/legal-page";

export const metadata: Metadata = {
  title: "Terms of Service · StackChips",
  description: "Age limits, fair play, computer opponents, payments and dispute terms for StackChips, StackAcres and StackDead.",
};

export default function TermsPage() {
  return <LegalPage slug="terms_of_service" />;
}
