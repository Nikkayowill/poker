import type { Metadata } from "next";
import { LegalPage } from "@/components/legal/legal-page";

export const metadata: Metadata = {
  title: "Supporting StackChips · StackChips",
  description: "How voluntary contributions work and how to cancel monthly support.",
};

export default function SupportPage() {
  return <LegalPage slug="support_disclosure" />;
}
