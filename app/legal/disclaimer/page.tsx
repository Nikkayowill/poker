import type { Metadata } from "next";
import { LegalPage } from "@/components/legal/legal-page";

export const metadata: Metadata = {
  title: "App Disclaimer · StackChips",
  description: "Game availability, accuracy, third-party services and limits of responsibility.",
};

export default function DisclaimerPage() {
  return <LegalPage slug="app_disclaimer" />;
}
