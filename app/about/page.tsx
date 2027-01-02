import type { Metadata } from "next";
import { AboutPage } from "@/components/info/about-page";

export const metadata: Metadata = {
  title: "About · StackChips",
  description: "Meet StackChips, StackAcres and StackDead. Learn who can play, how Gold works and where to find support.",
};

export default function Page() {
  return <AboutPage />;
}
