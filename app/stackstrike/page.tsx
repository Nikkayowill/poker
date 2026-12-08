import type { Metadata } from "next";
import { StackStrikeGame } from "@/components/stackstrike/stackstrike-game";

export const metadata: Metadata = {
  title: "StackDead",
  icons: { icon: "/stackstrike/icon-512.png", apple: "/stackstrike/apple-touch-icon.png" },
  openGraph: {
    title: "StackDead",
    description: "Survive the night.",
    images: [{ url: "/stackstrike/thumbnail.png", width: 1200, height: 630 }],
  },
  twitter: { card: "summary_large_image", images: ["/stackstrike/thumbnail.png"] },
};

export default function StackStrikePage() {
  return <StackStrikeGame />;
}
