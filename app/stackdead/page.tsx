import type { Metadata } from "next";
import { StackDeadGame } from "@/components/stackdead/stackdead-game";

export const metadata: Metadata = {
  title: "StackDead",
  icons: { icon: "/stackdead/icon-512.png", apple: "/stackdead/apple-touch-icon.png" },
  openGraph: {
    title: "StackDead",
    description: "Survive the night.",
    images: [{ url: "/stackdead/thumbnail.png", width: 1200, height: 630 }],
  },
  twitter: { card: "summary_large_image", images: ["/stackdead/thumbnail.png"] },
};

export default function StackDeadPage() {
  return <StackDeadGame />;
}
