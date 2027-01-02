import type { Metadata } from "next";
import { LegalPage } from "@/components/legal/legal-page";

export const metadata: Metadata = {
  title: "Privacy Policy · StackChips",
  description: "How StackChips, StackAcres and StackDead use profile data, cookies, game records and payments, and how to request deletion.",
};

export default function PrivacyPage() {
  return <LegalPage slug="privacy_policy" />;
}
