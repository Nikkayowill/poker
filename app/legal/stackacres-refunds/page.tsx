import type { Metadata } from "next";
import { LegalPage } from "@/components/legal/legal-page";

export const metadata: Metadata = {
  title: "StackAcres Refund Policy · StackChips",
  description: "How to request a refund within 14 days with under 2 hours of play, and what happens to your farm saves.",
};

export default function StackAcresRefundsPage() {
  return <LegalPage slug="stackacres_refund_policy" />;
}
