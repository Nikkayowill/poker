import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "StackChips - Poker, Puzzles & Duels",
    short_name: "StackChips",
    description:
      "Free online games: six-max Texas Hold’em, 1v1 skill duels, cribbage and daily puzzles, one Gold wallet across all of them.",
    start_url: "/",
    display: "standalone",
    // Keep theme_color in step with app/layout.tsx's themeColor.
    background_color: "#241530",
    theme_color: "#150a2b",
    orientation: "portrait-primary",
    // List only icons that exist: Chrome treats an unfetchable icon as a failed install criterion.
    icons: [
      {
        src: "/icons/icon-stacked.svg",
        sizes: "any",
        type: "image/svg+xml",
        purpose: "any",
      },
      {
        src: "/icons/icon-192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/icon-512-maskable.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}
