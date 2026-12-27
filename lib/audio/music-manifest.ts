export const MENU_MUSIC_TRACKS: readonly string[] = [
  "/sounds/StackChips_Track1.mp3",
  "/sounds/StackChips_Track2.mp3",
  "/sounds/StackChips_Track3.mp3",
  "/sounds/StackChips_Track4.mp3",
  "/sounds/StackChips_Track5.mp3",
  "/sounds/StackChips_Track6.mp3",
  "/sounds/StackChips_Track7.mp3",
];

export const MENU_MUSIC_METADATA = {
  title: "StackChips",
  artist: "High Roller Arcade",
  album: "StackChips",
  artwork: [
    { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
    { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
  ],
} as const;

export const MENU_MUSIC_GAIN = 0.35;
