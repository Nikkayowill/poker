import type { Metadata } from "next";
import { HelpPage } from "@/components/info/help-page";

export const metadata: Metadata = {
  title: "Help · StackChips",
  description: "Get help with sign-in, farm saves, Gold, notifications, refunds, monthly support and account deletion.",
};

export default function Page() {
  return <HelpPage />;
}
